"""Locating and verifying the pinned zod baseline.

The task packages must be generated from exactly the source tree that ships
inside ``baseline-zod-v4.6.7.tar.gz``. Reading the source from the archive
(rather than an arbitrary working tree) makes generation independent of local
edits and guarantees that the emitted patch applies to the container image.
"""

from __future__ import annotations

import os
import sys
import tarfile
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from .util import FactoryError, read_json, run, sha256_file, sha256_text, write_text


DEFAULT_REPO_URL = "https://github.com/colinhacks/zod"
DEFAULT_TAG = "v4.6.7"
DEFAULT_COMMIT = "b500a2ee95134f81d74da7911d7378dd2853d042"
DEFAULT_VERSION = "4.6.7"
DEFAULT_LICENSE = "MIT"
SOURCE_MODULE = "packages/zod/src/v4/classic/schemas.ts"


@dataclass(frozen=True)
class RepoInfo:
    submission_root: Path
    source_root: Path
    base_commit: str
    tag: str
    version: str
    repository_url: str
    license: str
    license_file: Path | None
    tarball: Path
    tarball_sha256: str
    source_module: str
    baseline_source: str
    baseline_source_sha256: str
    node_modules: Path | None
    git_root: Path | None


def _submission_root(root: Path) -> Path:
    if (root / "upstream" / "zod").is_dir() and (root / "tasks").is_dir():
        return root
    if root.name == "zod" and (root.parent.parent / "tasks").is_dir():
        return root.parent.parent
    if (root / "tasks").is_dir() or (root / "docs" / "BASELINE_MANIFEST.json").is_file():
        return root
    return root


def _source_root(root: Path, submission_root: Path) -> Path:
    candidates = [
        submission_root / "upstream" / "zod",
        root,
        submission_root,
    ]
    for candidate in candidates:
        if (candidate / SOURCE_MODULE).is_file():
            return candidate
    raise FactoryError(
        f"Could not find {SOURCE_MODULE} under {root}. "
        "Point --repo at the zod checkout or the HACKATHON_FINAL submission root."
    )


def _manifest(submission_root: Path) -> dict[str, Any]:
    path = submission_root / "docs" / "BASELINE_MANIFEST.json"
    if path.is_file():
        return read_json(path)
    return {}


def _tarball_source(tarball: Path, member_suffix: str) -> str:
    with tarfile.open(tarball, "r:*") as archive:
        for member in archive.getmembers():
            if member.name.endswith(member_suffix) and member.isfile():
                handle = archive.extractfile(member)
                if handle is None:
                    break
                return handle.read().decode("utf-8")
    raise FactoryError(f"Baseline archive {tarball} does not contain {member_suffix}")


def _git_head(root: Path) -> str | None:
    if not (root / ".git").exists():
        return None
    result = run(["git", "-C", str(root), "rev-parse", "HEAD"], check=False)
    if result.returncode != 0:
        return None
    return (result.stdout or "").strip() or None


def _find_node_modules(root: Path, submission_root: Path, explicit: Path | None) -> Path | None:
    candidates: list[Path] = []
    if explicit:
        candidates.append(explicit)
    env = os.environ.get("ZOD_NODE_MODULES")
    if env:
        candidates.append(Path(env))
    candidates.extend(
        [
            root / "node_modules",
            submission_root / "node_modules",
            submission_root / "upstream" / "zod" / "node_modules",
            root.parent / "node_modules",
        ]
    )
    for candidate in candidates:
        if (candidate / ".bin" / "vitest").exists():
            return candidate
    return None


def _resolve_tarball(submission_root: Path, root: Path, explicit: Path | None) -> Path:
    candidates: list[Path] = []
    if explicit:
        candidates.append(explicit)
    candidates.extend(
        [
            submission_root / "baseline-zod-v4.6.7.tar.gz",
            root / "baseline-zod-v4.6.7.tar.gz",
        ]
    )
    for candidate in candidates:
        if candidate.is_file():
            return candidate
    raise FactoryError(
        "Baseline archive not found. Pass --tarball, or place "
        "baseline-zod-v4.6.7.tar.gz in the submission root."
    )


def load_repo(
    root: Path,
    *,
    base_commit: str | None = None,
    tag: str | None = None,
    tarball: Path | None = None,
    deps: Path | None = None,
    allow_source_mismatch: bool = False,
) -> RepoInfo:
    root = root.resolve()
    submission_root = _submission_root(root)
    source_root = _source_root(root, submission_root)
    manifest = _manifest(submission_root)

    is_submission_wrapper = source_root == submission_root and (submission_root / "docs" / "BASELINE_MANIFEST.json").is_file()
    resolved_commit = None if is_submission_wrapper else _git_head(source_root)
    expected_commit = base_commit or manifest.get("base_commit") or resolved_commit or DEFAULT_COMMIT
    if base_commit and resolved_commit and base_commit != resolved_commit:
        raise FactoryError(
            f"Requested base commit {base_commit} but checkout is at {resolved_commit}. "
            "Check out the pinned tag or pass --allow-source-mismatch."
        )
    if not base_commit and manifest.get("base_commit") and resolved_commit:
        if manifest["base_commit"] != resolved_commit:
            raise FactoryError(
                f"Baseline manifest pins {manifest['base_commit']} but the clone is at "
                f"{resolved_commit}. Refusing to generate mixed-baseline tasks."
            )

    archive = _resolve_tarball(submission_root, root, tarball)
    archive_sha = sha256_file(archive)
    manifest_sha = manifest.get("baseline_archive_sha256")
    if manifest_sha and archive_sha != manifest_sha:
        print(
            f"warning: baseline archive hash {archive_sha} does not match manifest {manifest_sha}",
            file=sys.stderr,
        )

    baseline_source = _tarball_source(archive, SOURCE_MODULE)
    working_source_path = source_root / SOURCE_MODULE
    if working_source_path.is_file():
        working_source = working_source_path.read_text(encoding="utf-8")
        if working_source != baseline_source and not allow_source_mismatch:
            raise FactoryError(
                f"{working_source_path} differs from the file inside {archive.name}. "
                "Refusing to generate a patch that may not apply in the container. "
                "Restore the pinned source or pass --allow-source-mismatch."
            )

    license_file = submission_root / "LICENSES" / "ZOD_LICENSE"
    if not license_file.is_file():
        for candidate in (source_root / "LICENSE", source_root / "LICENSE.md", source_root / "LICENSE.txt"):
            if candidate.is_file():
                license_file = candidate
                break
        else:
            license_file = None

    node_modules = _find_node_modules(source_root, submission_root, deps)

    return RepoInfo(
        submission_root=submission_root,
        source_root=source_root,
        base_commit=expected_commit,
        tag=tag or manifest.get("selected_tag") or DEFAULT_TAG,
        version=manifest.get("repository_version") or DEFAULT_VERSION,
        repository_url=manifest.get("repository_url") or DEFAULT_REPO_URL,
        license=manifest.get("license") or DEFAULT_LICENSE,
        license_file=license_file,
        tarball=archive,
        tarball_sha256=archive_sha,
        source_module=SOURCE_MODULE,
        baseline_source=baseline_source,
        baseline_source_sha256=sha256_text(baseline_source),
        node_modules=node_modules,
        git_root=source_root if (source_root / ".git").exists() else None,
    )


def doctor(repo: RepoInfo, harbor_bin: str | None = None) -> dict[str, Any]:
    import shutil

    checks: dict[str, Any] = {
        "submission_root": str(repo.submission_root),
        "source_root": str(repo.source_root),
        "base_commit": repo.base_commit,
        "tag": repo.tag,
        "version": repo.version,
        "baseline_archive": str(repo.tarball),
        "baseline_archive_sha256": repo.tarball_sha256,
        "baseline_source_sha256": repo.baseline_source_sha256,
        "license_file": str(repo.license_file) if repo.license_file else None,
        "node_modules": str(repo.node_modules) if repo.node_modules else None,
        "node": shutil.which("node"),
        "pnpm": shutil.which("pnpm"),
        "git": shutil.which("git"),
        "harbor": shutil.which(harbor_bin) if harbor_bin else shutil.which("harbor"),
        "docker": shutil.which("docker"),
    }
    checks["ready_for_probe"] = bool(repo.node_modules)
    checks["ready_for_harbor"] = bool(checks["harbor"])
    checks["ready_for_docker"] = bool(checks["docker"])
    if checks["docker"]:
        docker_info = run([checks["docker"], "info"], check=False, timeout=30)
        checks["docker_daemon"] = docker_info.returncode == 0
    else:
        checks["docker_daemon"] = False
    return checks


def ensure_extracted_baseline(repo: RepoInfo, destination: Path) -> Path:
    from .util import extract_tarball, ensure_dir

    if destination.exists() and (destination / repo.source_module).is_file():
        return destination
    ensure_dir(destination)
    extract_tarball(repo.tarball, destination)
    return destination


def read_baseline_member(repo: RepoInfo, relative_path: str) -> bytes:
    import tarfile

    with tarfile.open(repo.tarball, "r:*") as archive:
        for member in archive.getmembers():
            if member.name.endswith(relative_path) and member.isfile():
                handle = archive.extractfile(member)
                if handle is not None:
                    return handle.read()
    raise FactoryError(f"Baseline archive {repo.tarball} does not contain {relative_path}")
