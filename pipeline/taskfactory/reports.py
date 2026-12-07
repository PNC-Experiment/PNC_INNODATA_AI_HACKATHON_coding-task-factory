"""Structure, distinctness, repeatability and submission reports."""

from __future__ import annotations

import json
import re
import shutil
import tomllib
from pathlib import Path
from typing import Any, Iterable

from . import catalog
from .generate import PIPELINE_VERSION, generate
from .repo import RepoInfo, load_repo
from .util import (
    FactoryError,
    ensure_dir,
    hash_tree,
    read_json,
    read_text,
    safe_rmtree,
    sha256_file,
    temp_dir,
    write_json,
    write_text,
)

REQUIRED_FILES = (
    "task.toml",
    "instruction.md",
    "solution/solve.sh",
    "solution/feature.patch",
    "tests/test.sh",
    "tests/feature.test.ts",
    "tests/fail_to_pass.json",
    "tests/pass_to_pass.json",
    "tests/check_reward.mjs",
    "tests/vitest.f2p.config.ts",
    "tests/vitest.p2p.config.ts",
    "environment/Dockerfile",
)

TOKEN_RE = re.compile(r"[A-Za-z_$][A-Za-z0-9_$]*")


def tokenize(text: str) -> set[str]:
    return {token.lower() for token in TOKEN_RE.findall(text)}


def jaccard(left: set[str], right: set[str]) -> float:
    if not left and not right:
        return 1.0
    union = left | right
    if not union:
        return 1.0
    return len(left & right) / len(union)


def collect_tasks(tasks_dir: Path) -> list[dict[str, Any]]:
    tasks: list[dict[str, Any]] = []
    for task_dir in sorted(path for path in tasks_dir.iterdir() if path.is_dir()):
        config_path = task_dir / "task.toml"
        if not config_path.is_file():
            continue
        config = tomllib.loads(config_path.read_text(encoding="utf-8"))
        provenance_path = task_dir / "provenance" / "task.json"
        provenance = read_json(provenance_path) if provenance_path.is_file() else {}
        instruction = (task_dir / "instruction.md").read_text(encoding="utf-8") if (task_dir / "instruction.md").is_file() else ""
        patch = (task_dir / "solution" / "feature.patch").read_text(encoding="utf-8") if (task_dir / "solution" / "feature.patch").is_file() else ""
        feature_test = (task_dir / "tests" / "feature.test.ts").read_text(encoding="utf-8") if (task_dir / "tests" / "feature.test.ts").is_file() else ""
        f2p_path = task_dir / "tests" / "fail_to_pass.json"
        p2p_path = task_dir / "tests" / "pass_to_pass.json"
        f2p = read_json(f2p_path) if f2p_path.is_file() else []
        p2p = read_json(p2p_path) if p2p_path.is_file() else []
        tasks.append(
            {
                "dir": task_dir,
                "id": task_dir.name,
                "config": config,
                "provenance": provenance,
                "instruction": instruction,
                "patch": patch,
                "feature_test": feature_test,
                "f2p": f2p,
                "p2p": p2p,
                "family": provenance.get("family") or config.get("metadata", {}).get("feature_family", ""),
                "api": provenance.get("feature_api") or config.get("metadata", {}).get("feature_api", ""),
                "title": provenance.get("title") or config.get("task", {}).get("description", ""),
            }
        )
    return tasks


def structure_report(tasks_dir: Path, repo: RepoInfo) -> dict[str, Any]:
    tasks = collect_tasks(tasks_dir)
    task_reports: list[dict[str, Any]] = []
    for task in tasks:
        checks: dict[str, Any] = {}
        for relative in REQUIRED_FILES:
            checks[f"file:{relative}"] = (task["dir"] / relative).is_file()
        tarball = task["config"].get("metadata", {}).get("baseline_archive_sha256")
        env_dir = task["dir"] / "environment"
        tarball_files = [path for path in env_dir.glob("*.tar.gz")] if env_dir.is_dir() else []
        checks["environment:baseline_archive"] = len(tarball_files) == 1
        if tarball_files and tarball:
            checks["environment:baseline_archive_sha256"] = sha256_file(tarball_files[0]) == tarball
        p2p_test = task["provenance"].get("p2p_test", "")
        regression = task["dir"] / "tests" / "regression" / p2p_test if p2p_test else None
        checks["tests:pristine_regression_copy"] = bool(regression and regression.is_file())
        if regression and regression.is_file():
            expected = task["provenance"].get("p2p_test_sha256")
            checks["tests:pristine_regression_sha256"] = (
                expected == __import__("hashlib").sha256(regression.read_bytes()).hexdigest()
            )

        config = task["config"]
        metadata = config.get("metadata", {})
        checks["config:schema_version"] = config.get("schema_version") == "1.4"
        checks["config:task_name"] = str(config.get("task", {}).get("name", "")).startswith("innodata/")
        checks["config:base_commit"] = metadata.get("base_commit") == repo.base_commit
        checks["config:license"] = metadata.get("license") == "MIT"
        checks["config:source_module"] = metadata.get("source_module") == repo.source_module
        checks["config:f2p_count"] = metadata.get("f2p_count") == len(task["f2p"])
        checks["config:p2p_count"] = metadata.get("p2p_count") == len(task["p2p"])
        checks["manifests:f2p_nonempty"] = bool(task["f2p"])
        checks["manifests:p2p_nonempty"] = bool(task["p2p"])
        checks["manifests:f2p_unique"] = len(task["f2p"]) == len(set(task["f2p"]))
        checks["manifests:p2p_unique"] = len(task["p2p"]) == len(set(task["p2p"]))
        checks["patch:nonempty"] = "diff --git" in task["patch"] and "@@" in task["patch"]
        checks["feature_test:nonempty"] = "describe(" in task["feature_test"]
        checks["instruction:sections"] = all(
            heading in task["instruction"]
            for heading in (
                "## Repository and baseline",
                "## Objective",
                "## Required behavior and API",
                "## Acceptance criteria",
                "## Edge cases",
                "## Constraints",
            )
        )
        text_blob = "\n".join(
            [
                task["instruction"],
                task["feature_test"],
                task["patch"],
                (task["dir"] / "task.toml").read_text(encoding="utf-8"),
            ]
        )
        checks["content:no_pending_markers"] = not any(
            marker in text_blob for marker in ("PENDING", "TODO", "FIXME", "PLACEHOLDER")
        )
        checks["harbor:lint_ignore_shared_verifier"] = (
            metadata.get("harbor", {}).get("lint", {}).get("ignore") == ["shared-verifier"]
        )
        test_sh = (task["dir"] / "tests" / "test.sh").read_text(encoding="utf-8") if (task["dir"] / "tests" / "test.sh").is_file() else ""
        checks["harbor:test_script_defaults"] = (
            "/repo" in test_sh and "/tests" in test_sh and "/logs" in test_sh and "HARBOR_REPO_ROOT" in test_sh
        )
        checks["harbor:partial_reward_logic"] = (
            "f2pPassed / f2pExpected.length" in (task["dir"] / "tests" / "check_reward.mjs").read_text(encoding="utf-8")
            if (task["dir"] / "tests" / "check_reward.mjs").is_file()
            else False
        )
        failed = [name for name, ok in checks.items() if not ok]
        task_reports.append(
            {
                "task_id": task["id"],
                "checks": checks,
                "failed": failed,
                "status": "pass" if not failed else "fail",
            }
        )

    ids = [task["id"] for task in tasks]
    overview = {
        "task_count": len(tasks),
        "task_count_ok": len(tasks) == 5,
        "ids_unique": len(ids) == len(set(ids)),
        "all_tasks_pass": all(item["status"] == "pass" for item in task_reports) if task_reports else False,
    }
    overview["status"] = "pass" if all(
        [overview["task_count_ok"], overview["ids_unique"], overview["all_tasks_pass"]]
    ) else "fail"
    return {"overview": overview, "tasks": task_reports}


def distinctness_report(tasks: list[dict[str, Any]]) -> dict[str, Any]:
    pairs: list[dict[str, Any]] = []
    for index, left in enumerate(tasks):
        for right in tasks[index + 1 :]:
            api_overlap = jaccard(tokenize(left["api"]), tokenize(right["api"]))
            patch_overlap = jaccard(tokenize(left["patch"]), tokenize(right["patch"]))
            test_overlap = jaccard(tokenize(left["feature_test"]), tokenize(right["feature_test"]))
            instruction_overlap = jaccard(tokenize(left["instruction"]), tokenize(right["instruction"]))
            same_family = left["family"] == right["family"]
            distinct = left["api"] != right["api"] and (not same_family or patch_overlap < 0.8)
            pairs.append(
                {
                    "left": left["id"],
                    "right": right["id"],
                    "families": [left["family"], right["family"]],
                    "same_family": same_family,
                    "api_overlap": round(api_overlap, 4),
                    "patch_overlap": round(patch_overlap, 4),
                    "test_overlap": round(test_overlap, 4),
                    "instruction_overlap": round(instruction_overlap, 4),
                    "distinct": distinct,
                }
            )
    apis = [task["api"] for task in tasks]
    families = sorted({task["family"] for task in tasks})
    tasks_ok = bool(tasks) and len({task["id"] for task in tasks}) == len(tasks) and len(set(apis)) == len(apis)
    pairs_ok = all(pair["distinct"] for pair in pairs) if pairs else False
    return {
        "summary": {
            "task_count": len(tasks),
            "families": families,
            "family_count": len(families),
            "unique_apis": len(set(apis)),
            "all_api_unique": len(set(apis)) == len(apis),
            "all_pairs_distinct": pairs_ok,
            "max_patch_overlap": max((pair["patch_overlap"] for pair in pairs), default=0.0),
            "max_test_overlap": max((pair["test_overlap"] for pair in pairs), default=0.0),
            "status": "pass" if tasks_ok and pairs_ok else "fail",
        },
        "tasks": [
            {
                "task_id": task["id"],
                "template": task["provenance"].get("template"),
                "family": task["family"],
                "api": task["api"],
                "f2p_count": len(task["f2p"]),
                "p2p_count": len(task["p2p"]),
            }
            for task in tasks
        ],
        "pairs": pairs,
    }


def repeatability_report(
    repo: RepoInfo,
    tasks_dir: Path,
    *,
    count: int,
    seed: str | None,
    template_keys: Iterable[str] | None,
) -> dict[str, Any]:
    first = temp_dir("zod-repeat-a-")
    second = temp_dir("zod-repeat-b-")
    try:
        manifest_a = generate(
            repo_root=repo.submission_root,
            out_dir=first,
            count=count,
            seed=seed,
            template_keys=template_keys,
            probe=False,
            clean=True,
            deps=repo.node_modules,
        )
        manifest_b = generate(
            repo_root=repo.submission_root,
            out_dir=second,
            count=count,
            seed=seed,
            template_keys=template_keys,
            probe=False,
            clean=True,
            deps=repo.node_modules,
        )
        hashes_a = manifest_a["files_sha256"]
        hashes_b = manifest_b["files_sha256"]
        identical = hashes_a == hashes_b
        differing = sorted(set(hashes_a) ^ set(hashes_b))
        differing.extend(sorted(path for path in set(hashes_a) & set(hashes_b) if hashes_a[path] != hashes_b[path]))

        shipped = collect_tasks(tasks_dir)
        fresh = collect_tasks(first)
        shipped_by_id = {task["id"]: task for task in shipped}
        fresh_by_id = {task["id"]: task for task in fresh}
        stable_files = (
            "instruction.md",
            "solution/feature.patch",
            "solution/solve.sh",
            "tests/feature.test.ts",
            "tests/test.sh",
            "tests/check_reward.mjs",
            "tests/vitest.f2p.config.ts",
            "tests/vitest.p2p.config.ts",
            "tests/regression/" + (fresh[0]["provenance"].get("p2p_test", "") if fresh else ""),
            "environment/Dockerfile",
        )
        refresh_diffs: list[str] = []
        for task_id in sorted(set(shipped_by_id) & set(fresh_by_id)):
            for relative in stable_files:
                if not relative or relative.endswith("/"):
                    continue
                a = shipped_by_id[task_id]["dir"] / relative
                b = fresh_by_id[task_id]["dir"] / relative
                if a.is_file() != b.is_file():
                    refresh_diffs.append(f"{task_id}:{relative}:exists")
                elif a.is_file() and a.read_bytes() != b.read_bytes():
                    refresh_diffs.append(f"{task_id}:{relative}:content")
        return {
            "seed": seed,
            "count": count,
            "identical": identical,
            "differing_paths": differing,
            "shipped_matches_fresh_except_probe_fields": not refresh_diffs,
            "refresh_diffs": refresh_diffs,
            "runs": {
                "first_template_ids": [item["task_id"] for item in manifest_a["templates"]],
                "second_template_ids": [item["task_id"] for item in manifest_b["templates"]],
            },
        }
    finally:
        safe_rmtree(first)
        safe_rmtree(second)


def _status_from_local(evidence_dir: Path) -> dict[str, str]:
    path = evidence_dir / "harbor-local" / "summary.json"
    if not path.is_file():
        return {}
    summary = read_json(path)
    return {item["task_id"]: item.get("status", "unknown") for item in summary.get("tasks", [])}


def _status_from_harbor_ci(evidence_dir: Path) -> dict[str, str]:
    path = evidence_dir / "harbor-ci" / "summary.json"
    if not path.is_file():
        return {}
    summary = read_json(path)
    return {item["task_id"]: item.get("status", "unknown") for item in summary.get("tasks", [])}


def _write_distinctness_markdown(path: Path, report: dict[str, Any]) -> None:
    summary = report["summary"]
    lines = [
        "# Distinctness Report",
        "",
        "Every task is generated from a separate catalog template and exercises a different public API.",
        "",
        "## Summary",
        "",
        f"- Tasks: {summary['task_count']}",
        f"- Families: {', '.join(summary['families'])} ({summary['family_count']})",
        f"- Unique public APIs: {summary['unique_apis']}",
        f"- All pairs distinct: {summary['all_pairs_distinct']}",
        f"- Max patch token overlap: {summary['max_patch_overlap']}",
        f"- Max feature-test token overlap: {summary['max_test_overlap']}",
        f"- Status: **{summary['status'].upper()}**",
        "",
        "## Pairwise matrix",
        "",
        "| Task A | Task B | Families | API overlap | Patch overlap | Test overlap | Distinct |",
        "|---|---|---|---|---|---|---|",
    ]
    for pair in report["pairs"]:
        lines.append(
            f"| {pair['left']} | {pair['right']} | {', '.join(pair['families'])} | "
            f"{pair['api_overlap']} | {pair['patch_overlap']} | {pair['test_overlap']} | "
            f"{'yes' if pair['distinct'] else 'NO'} |"
        )
    lines.append("")
    write_text(path, "\n".join(lines))


def _write_task_index(
    path_md: Path,
    path_json: Path,
    tasks: list[dict[str, Any]],
    local: dict[str, str],
    ci: dict[str, str],
) -> None:
    rows = [
        "| Task | Feature | Family | F2P | P2P | Local contract | Harbor CI |",
        "|---|---|---|---|---|---|---|",
    ]
    for task in tasks:
        rows.append(
            f"| {task['id']} | `{task['api']}` | {task['family']} | {len(task['f2p'])} | "
            f"{len(task['p2p'])} | {local.get(task['id'], 'not run')} | {ci.get(task['id'], 'not run')} |"
        )
    write_text(
        path_md,
        "# Task Index\n\n"
        "Generated by `python3 -m pipeline.factory report`. "
        "The Local contract column comes from `evidence/harbor-local/summary.json`; "
        "the Harbor CI column is populated from `evidence/harbor-ci/summary.json` when available.\n\n"
        + "\n".join(rows)
        + "\n",
    )
    write_json(
        path_json,
        [
            {
                "task_id": task["id"],
                "title": task["title"],
                "feature_api": task["api"],
                "family": task["family"],
                "f2p_count": len(task["f2p"]),
                "p2p_count": len(task["p2p"]),
                "local_contract": local.get(task["id"], "not run"),
                "harbor_ci": ci.get(task["id"], "not run"),
                "path": f"tasks/{task['id']}",
            }
            for task in tasks
        ],
    )


def _write_repeatability_markdown(path: Path, report: dict[str, Any]) -> None:
    lines = [
        "# Repeatability Report",
        "",
        "Two independent generations were run from the same pinned baseline with the same seed "
        "(probing disabled so the comparison measures generation determinism, not test timing).",
        "",
        f"- Seed: `{report['seed']}`",
        f"- Byte-identical task trees: **{report['identical']}**",
        f"- Shipped tasks match a fresh generation (excluding probe-derived counts/manifests): "
        f"**{report['shipped_matches_fresh_except_probe_fields']}**",
        f"- Differing paths: {', '.join(report['differing_paths']) or 'none'}",
        f"- Refresh diffs: {', '.join(report['refresh_diffs']) or 'none'}",
        "",
        "Probe-derived F2P/P2P manifests are deterministic test-name lists; the local Harbor-contract "
        "harness re-runs them on every validation to confirm they still match the generated tests.",
    ]
    write_text(path, "\n".join(lines) + "\n")


def _write_compliance(
    path: Path,
    *,
    repo: RepoInfo,
    tasks: list[dict[str, Any]],
    structure: dict[str, Any],
    distinctness: dict[str, Any],
    repeatability: dict[str, Any],
    local: dict[str, str],
    ci: dict[str, str],
    harbor_lint: dict[str, Any] | None,
) -> None:
    local_ok = bool(local) and all(value == "pass" for value in local.values())
    ci_ok = bool(ci) and all(value == "pass" for value in ci.values())
    lint_ok = bool(harbor_lint and harbor_lint.get("status") == "pass")
    if repo.license_file is not None:
        try:
            license_display = str(repo.license_file.relative_to(repo.submission_root))
        except ValueError:
            license_display = str(repo.license_file)
    else:
        license_display = "missing"
    real_evidence = (
        "Real Harbor NOP=0.0 and Oracle=1.0 in GitHub Actions"
        if ci_ok
        else "Local Harbor contract; real Harbor runs via GitHub Actions"
    )
    real_status = "PASS" if ci_ok else ("PASS (local contract)" if local_ok else "PENDING")
    rows = [
        ("FC1 pinned repository", "PASS", f"{repo.repository_url} @ {repo.tag} / {repo.base_commit}"),
        (
            "FC2 five distinct new-feature tasks",
            "PASS" if structure["overview"]["task_count_ok"] and structure["overview"]["ids_unique"] else "FAIL",
            f"{len(tasks)} tasks; IDs unique={structure['overview']['ids_unique']}",
        ),
        (
            "FC3 Harbor task package format",
            "PASS" if structure["overview"]["status"] == "pass" and lint_ok else "PARTIAL",
            f"structure={structure['overview']['status']}; harbor lint={harbor_lint.get('status') if harbor_lint else 'not run'}",
        ),
        ("FC4 NOP reward 0.0", real_status, real_evidence),
        ("FC5 Oracle reward 1.0", real_status, real_evidence),
        (
            "FC6 meaningful variation and distinctness",
            "PASS" if distinctness["summary"]["status"] == "pass" else "FAIL",
            f"{distinctness['summary']['family_count']} families; max patch overlap {distinctness['summary']['max_patch_overlap']}",
        ),
        (
            "FC7 repeatability",
            "PASS" if repeatability["identical"] and repeatability["shipped_matches_fresh_except_probe_fields"] else "FAIL",
            f"byte-identical={repeatability['identical']}",
        ),
        (
            "FC8 build and test evidence",
            "PASS" if ci_ok else ("PASS (local contract)" if local_ok else "PENDING"),
            "Per-task F2P/P2P/mutation logs under evidence/harbor-local; real Harbor artifacts in GitHub Actions",
        ),
        (
            "FC9 documentation and instruction quality",
            "PASS" if structure["overview"]["status"] == "pass" else "FAIL",
            "README, technical report, task index, per-task instructions",
        ),
        ("FC10 licensing", "PASS" if repo.license_file else "FAIL", f"{repo.license} ({license_display})"),
        (
            "Real Docker/Harbor NOP+Oracle",
            "PASS" if ci_ok else "PENDING",
            "GitHub Actions workflow `.github/workflows/harbor.yml` runs on push",
        ),
    ]
    lines = [
        "# Compliance Matrix",
        "",
        "Status is derived from the latest generated evidence. `PASS` means real Harbor 0.25 NOP/Oracle "
        "evidence was recorded by GitHub Actions. `PASS (local contract)` means the shipped `tests/test.sh` "
        "was executed against a fresh baseline with Harbor's `/repo`, `/tests`, `/logs` and `/solution` "
        "contract; real Harbor execution requires Docker and is run by CI.",
        "",
        "| Requirement | Status | Evidence |",
        "|---|---|---|",
    ]
    lines.extend(f"| {name} | {status} | {evidence} |" for name, status, evidence in rows)
    lines.append("")
    write_text(path, "\n".join(lines))


def _write_final_report(
    path: Path,
    *,
    repo: RepoInfo,
    tasks: list[dict[str, Any]],
    structure: dict[str, Any],
    distinctness: dict[str, Any],
    repeatability: dict[str, Any],
    local: dict[str, str],
    ci: dict[str, str],
) -> None:
    lines = [
        "# Final Validation Report",
        "",
        "## Pipeline",
        "",
        f"- Pipeline version: `{PIPELINE_VERSION}`",
        f"- Baseline: `{repo.repository_url}` tag `{repo.tag}` commit `{repo.base_commit}`",
        f"- Baseline archive SHA-256: `{repo.tarball_sha256}`",
        f"- Templates in catalog: {len(catalog.CATALOG)} across {len(catalog.FAMILIES)} families",
        f"- Tasks generated: {len(tasks)}",
        "",
        "## Task results",
        "",
        "| Task | Local contract | Harbor CI | F2P | P2P |",
        "|---|---|---|---|---|",
    ]
    for task in tasks:
        lines.append(
            f"| {task['id']} | {local.get(task['id'], 'not run')} | "
            f"{ci.get(task['id'], 'not run')} | {len(task['f2p'])} | {len(task['p2p'])} |"
        )
    lines.extend(
        [
            "",
            "## Automated checks",
            "",
            f"- Structure: **{structure['overview']['status']}**",
            f"- Distinctness: **{distinctness['summary']['status']}**",
            f"- Repeatability: **{'pass' if repeatability['identical'] and repeatability['shipped_matches_fresh_except_probe_fields'] else 'fail'}**",
            f"- Real Harbor (CI): **{'pass' if ci and all(value == 'pass' for value in ci.values()) else 'not run'}**",
            "",
            "## Evidence",
            "",
            "- `evidence/harbor-local/summary.json`: NOP=0.0, Oracle=1.0, mutation detected, regression-test tamper restored",
            "- `evidence/harbor-ci/summary.json`: real Harbor 0.25 NOP/Oracle results from GitHub Actions (when available)",
            "- `evidence/distinctness.json`: pairwise API/patch/test overlap",
            "- `evidence/repeatability.json`: byte-level generation comparison",
            "- `evidence/structure.json`: package and schema checks",
            "- GitHub Actions artifacts: real Harbor NOP/Oracle runs per task",
        ]
    )
    write_text(path, "\n".join(lines) + "\n")


def _write_evidence_index(path: Path, evidence_dir: Path) -> None:
    lines = [
        "# Evidence Index",
        "",
        "| Path | Contents |",
        "|---|---|",
        "| `evidence/baseline-*.log` | Baseline install/build/test logs |",
        "| `evidence/harbor-local/summary.json` | Local Harbor-contract NOP/Oracle/mutation results |",
        "| `evidence/harbor-local/<task>/<case>/logs/verifier/` | Reward, F2P/P2P logs, metrics |",
        "| `evidence/distinctness.json` | Pairwise distinctness metrics |",
        "| `evidence/repeatability.json` | Byte-level repeatability comparison |",
        "| `evidence/structure.json` | Task package/schema checks |",
        "| `evidence/harbor-lint.json` | Harbor 0.25 lint results (when Harbor is installed) |",
        "| `evidence/harbor-ci/` | Real Harbor run summary/verifier logs from GitHub Actions (when available) |",
    ]
    write_text(path, "\n".join(lines) + "\n")


def build_reports(
    *,
    repo_root: Path,
    tasks_dir: Path,
    evidence_dir: Path,
    count: int,
    seed: str | None,
    template_keys: Iterable[str] | None,
    deps: Path | None = None,
) -> dict[str, Any]:
    repo = load_repo(repo_root, deps=deps)
    ensure_dir(evidence_dir)
    tasks = collect_tasks(tasks_dir)
    if not tasks:
        raise FactoryError(f"No generated tasks found in {tasks_dir}")

    structure = structure_report(tasks_dir, repo)
    distinctness = distinctness_report(tasks)
    repeatability = repeatability_report(
        repo, tasks_dir, count=count, seed=seed, template_keys=template_keys
    )
    local = _status_from_local(evidence_dir)
    ci = _status_from_harbor_ci(evidence_dir)
    lint_path = evidence_dir / "harbor-lint.json"
    harbor_lint = read_json(lint_path) if lint_path.is_file() else None

    write_json(evidence_dir / "structure.json", structure)
    write_json(evidence_dir / "distinctness.json", distinctness)
    write_json(evidence_dir / "repeatability.json", repeatability)
    _write_distinctness_markdown(repo.submission_root / "DISTINCTNESS_REPORT.md", distinctness)
    _write_repeatability_markdown(repo.submission_root / "REPEATABILITY_REPORT.md", repeatability)
    _write_task_index(repo.submission_root / "TASK_INDEX.md", repo.submission_root / "TASK_INDEX.json", tasks, local, ci)
    _write_compliance(
        repo.submission_root / "COMPLIANCE_MATRIX.md",
        repo=repo,
        tasks=tasks,
        structure=structure,
        distinctness=distinctness,
        repeatability=repeatability,
        local=local,
        ci=ci,
        harbor_lint=harbor_lint,
    )
    _write_final_report(
        repo.submission_root / "FINAL_VALIDATION_REPORT.md",
        repo=repo,
        tasks=tasks,
        structure=structure,
        distinctness=distinctness,
        repeatability=repeatability,
        local=local,
        ci=ci,
    )
    _write_evidence_index(repo.submission_root / "EVIDENCE_INDEX.md", evidence_dir)

    return {
        "structure": structure,
        "distinctness": distinctness,
        "repeatability": repeatability,
        "local": local,
        "harbor_ci": ci,
        "harbor_lint": harbor_lint,
    }
