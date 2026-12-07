"""Shared helpers for the zod Coding Task Factory.

Standard library only. The pipeline must run on a clean Python 3.11/3.12
interpreter with no third-party packages.
"""

from __future__ import annotations

import hashlib
import json
import os
import shutil
import subprocess
import sys
import tarfile
import tempfile
from pathlib import Path
from typing import Any, Iterable, Sequence


class FactoryError(RuntimeError):
    """Raised when the factory cannot safely produce or validate a task."""


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def sha256_text(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def read_text(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def write_text(path: Path, text: str, *, executable: bool = False) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")
    if executable:
        path.chmod(0o755)


def read_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2, sort_keys=False) + "\n", encoding="utf-8")


def ensure_dir(path: Path) -> Path:
    path.mkdir(parents=True, exist_ok=True)
    return path


def run(
    command: Sequence[str],
    *,
    cwd: Path | None = None,
    env: dict[str, str] | None = None,
    check: bool = True,
    capture: bool = True,
    timeout: float | None = None,
) -> subprocess.CompletedProcess[str]:
    printable = " ".join(str(part) for part in command)
    print(f"$ {printable}", file=sys.stderr)
    merged_env = os.environ.copy()
    if env:
        merged_env.update(env)
    try:
        result = subprocess.run(
            [str(part) for part in command],
            cwd=str(cwd) if cwd else None,
            env=merged_env,
            text=True,
            capture_output=capture,
            timeout=timeout,
            check=False,
        )
    except FileNotFoundError as exc:
        raise FactoryError(f"Required executable not found: {command[0]}") from exc
    if check and result.returncode != 0:
        stderr = (result.stderr or "").strip()
        stdout = (result.stdout or "").strip()
        detail = stderr or stdout or "(no output)"
        raise FactoryError(f"Command failed with exit {result.returncode}: {printable}\n{detail}")
    return result


def which(name: str) -> str | None:
    return shutil.which(name)


def hardlink_or_copy(source: str, destination: str) -> str:
    try:
        os.link(source, destination)
        return destination
    except OSError:
        return shutil.copy2(source, destination)


def link_tree(source: Path, destination: Path) -> None:
    """Copy a dependency tree using hardlinks, preserving relative symlinks.

    Preserving symlinks is essential: ``node_modules/zod`` is a relative
    symlink to ``../packages/zod`` inside the zod workspace. A top-level
    symlink for ``node_modules`` would resolve that relative target against
    the original workspace and defeat the point of the isolated checkout.
    """

    if destination.exists():
        return
    shutil.copytree(
        source,
        destination,
        symlinks=True,
        copy_function=hardlink_or_copy,
        ignore=shutil.ignore_patterns(".git"),
    )


def extract_tarball(archive: Path, destination: Path) -> None:
    """Extract a tar archive, stripping the first path component safely."""

    ensure_dir(destination)
    root = destination.resolve()
    with tarfile.open(archive, "r:*") as tar:
        members = []
        for member in tar.getmembers():
            parts = Path(member.name).parts
            if not parts:
                continue
            if member.name.startswith("/") or ".." in parts:
                raise FactoryError(f"Unsafe path in baseline archive: {member.name}")
            if len(parts) == 1:
                continue
            relative = Path(*parts[1:])
            member.name = str(relative)
            if member.isdir():
                member.mode = 0o755
            members.append(member)
        tar.extractall(root, members=members)


def copy_tree(source: Path, destination: Path) -> None:
    if destination.exists():
        shutil.rmtree(destination)
    shutil.copytree(source, destination, symlinks=True)


def relative_files(root: Path, *, exclude: Iterable[str] = ()) -> list[Path]:
    excluded = set(exclude)
    files: list[Path] = []
    for path in sorted(root.rglob("*")):
        if not path.is_file():
            continue
        rel = path.relative_to(root).as_posix()
        if any(rel == item or rel.startswith(item.rstrip("/") + "/") for item in excluded):
            continue
        files.append(path)
    return files


def hash_tree(root: Path, *, exclude: Iterable[str] = ()) -> dict[str, str]:
    result: dict[str, str] = {}
    for path in relative_files(root, exclude=exclude):
        result[path.relative_to(root).as_posix()] = sha256_file(path)
    return result


def find_files(root: Path, name: str) -> list[Path]:
    return sorted(path for path in root.rglob(name) if path.is_file())


def temp_dir(prefix: str = "taskfactory-") -> Path:
    return Path(tempfile.mkdtemp(prefix=prefix))


def safe_rmtree(path: Path) -> None:
    if path.exists():
        shutil.rmtree(path)


def toml_escape(value: str) -> str:
    return value.replace("\\", "\\\\").replace('"', '\\"')


def toml_string(value: str) -> str:
    return f'"{toml_escape(value)}"'
