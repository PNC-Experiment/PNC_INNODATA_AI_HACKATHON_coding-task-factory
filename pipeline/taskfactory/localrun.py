"""Execute task packages against the exact Harbor filesystem contract locally.

Docker is unavailable on the development host, so this harness reproduces the
observable Harbor contract without containers:

  * a fresh checkout of the pinned baseline at ``HARBOR_REPO_ROOT``
  * task tests at ``HARBOR_TESTS_ROOT``
  * logs and reward at ``HARBOR_LOGS_ROOT``
  * the solution at ``HARBOR_SOLUTION_ROOT``

The shipped ``tests/test.sh`` defaults to the real Harbor paths (``/repo``,
``/tests``, ``/logs``, ``/solution``) and only uses the environment overrides
when this harness sets them. NOP, Oracle and mutation runs all exercise the
same script Harbor runs.
"""

from __future__ import annotations

import datetime as dt
from pathlib import Path
from typing import Any

from .generate import prepare_workspace
from .repo import load_repo
from .util import (
    FactoryError,
    ensure_dir,
    read_json,
    read_text,
    run,
    safe_rmtree,
    temp_dir,
    write_json,
    write_text,
)

TAMPERED_TEST = """import { test } from "vitest";

test("tampered regression test", () => {
  throw new Error("this test must be replaced by the verifier");
});
"""


def _reward(path: Path) -> float | None:
    try:
        return float(path.read_text(encoding="utf-8").strip())
    except (OSError, ValueError):
        return None


def _metrics(path: Path) -> dict[str, Any] | None:
    try:
        return read_json(path)
    except (OSError, ValueError):
        return None


def _reset(workspace: Path) -> None:
    run(["git", "reset", "--hard", "HEAD"], cwd=workspace)
    run(["git", "clean", "-fd", "-e", "node_modules"], cwd=workspace)


def _run_case(
    *,
    workspace: Path,
    task_dir: Path,
    case_dir: Path,
    source_module: str,
    apply_solution: bool,
    mutation: dict[str, str] | None,
    p2p_test: str,
    tamper: bool,
) -> dict[str, Any]:
    _reset(workspace)
    if tamper:
        tamper_path = workspace / p2p_test
        ensure_dir(tamper_path.parent)
        write_text(tamper_path, TAMPERED_TEST)

    logs_dir = case_dir / "logs"
    verifier_dir = logs_dir / "verifier"
    ensure_dir(verifier_dir)
    env = {
        "HARBOR_REPO_ROOT": str(workspace),
        "HARBOR_TESTS_ROOT": str(task_dir / "tests"),
        "HARBOR_LOGS_ROOT": str(logs_dir),
        "HARBOR_SOLUTION_ROOT": str(task_dir / "solution"),
    }

    if apply_solution:
        solve = run(["bash", str(task_dir / "solution" / "solve.sh")], env=env, check=False)
        write_text(case_dir / "solve.log", (solve.stdout or "") + (solve.stderr or ""))
        if solve.returncode != 0:
            return {
                "reward": None,
                "error": f"solve.sh failed with exit {solve.returncode}",
                "solve_exit": solve.returncode,
            }

    if mutation is not None:
        source_path = workspace / source_module
        source = read_text(source_path)
        find = mutation.get("find", "")
        replace = mutation.get("replace", "")
        occurrences = source.count(find)
        if not find or occurrences != 1:
            return {
                "reward": None,
                "error": f"mutation anchor matched {occurrences} times (expected 1)",
            }
        write_text(source_path, source.replace(find, replace, 1))

    test = run(["bash", str(task_dir / "tests" / "test.sh")], env=env, check=False)
    write_text(case_dir / "test.log", (test.stdout or "") + (test.stderr or ""))
    reward = _reward(verifier_dir / "reward.txt")
    metrics = _metrics(verifier_dir / "metrics.json")
    integrity = (
        (verifier_dir / "integrity.log").read_text(encoding="utf-8")
        if (verifier_dir / "integrity.log").is_file()
        else ""
    )

    restored = None
    if tamper:
        pristine = task_dir / "tests" / "regression" / p2p_test
        target = workspace / p2p_test
        restored = (
            pristine.is_file()
            and target.is_file()
            and pristine.read_text(encoding="utf-8") == target.read_text(encoding="utf-8")
        )

    return {
        "reward": reward,
        "test_exit": test.returncode,
        "metrics": metrics,
        "integrity_log": integrity.strip(),
        "regression_restored": restored,
    }


def validate(
    *,
    repo_root: Path,
    tasks_dir: Path,
    out_dir: Path,
    deps: Path | None = None,
    only: list[str] | None = None,
    skip_mutation: bool = False,
    keep_workspace: bool = False,
) -> dict[str, Any]:
    repo = load_repo(repo_root, deps=deps)
    if repo.node_modules is None:
        raise FactoryError(
            "Local Harbor-contract validation needs installed dependencies. "
            "Pass --deps or set ZOD_NODE_MODULES."
        )

    task_dirs = sorted(
        path for path in tasks_dir.iterdir() if path.is_dir() and (path / "task.toml").is_file()
    )
    if not task_dirs:
        raise FactoryError(f"No task packages found in {tasks_dir}")
    if only:
        wanted = set(only)
        task_dirs = [path for path in task_dirs if path.name in wanted or any(item in path.name for item in wanted)]
        if not task_dirs:
            raise FactoryError(f"--only did not match any task in {tasks_dir}")

    workspace = prepare_workspace(repo, temp_dir("zod-local-run-"))
    safe_rmtree(out_dir)
    ensure_dir(out_dir)
    summary: dict[str, Any] = {
        "generated_at": dt.datetime.now(dt.timezone.utc).isoformat(),
        "harness": "local-harbor-contract",
        "note": (
            "Docker/Harbor itself was unavailable on this host. This harness runs the shipped "
            "tests/test.sh with Harbor-equivalent env-var overrides and the same /repo, /tests, "
            "/logs and /solution contract. Real Harbor execution is performed by the GitHub Actions "
            "workflow on a Docker-capable runner."
        ),
        "base_commit": repo.base_commit,
        "baseline_archive_sha256": repo.tarball_sha256,
        "tasks": [],
    }
    failures: list[str] = []

    try:
        for task_dir in task_dirs:
            task_id = task_dir.name
            provenance_path = task_dir / "provenance" / "task.json"
            if not provenance_path.is_file():
                failures.append(f"{task_id}: missing provenance/task.json")
                continue
            provenance = read_json(provenance_path)
            f2p = read_json(task_dir / "tests" / "fail_to_pass.json")
            p2p = read_json(task_dir / "tests" / "pass_to_pass.json")
            if not f2p or not p2p:
                failures.append(f"{task_id}: empty F2P/P2P manifests (regenerate with probing)")
                continue

            source_module = provenance.get("source_module", repo.source_module)
            mutation = provenance.get("mutation")
            p2p_test = provenance.get("p2p_test", "")
            p2p_pristine = task_dir / "tests" / "regression" / p2p_test
            if not p2p_test or not p2p_pristine.is_file():
                failures.append(f"{task_id}: missing pristine regression copy for {p2p_test!r}")
                continue

            task_result: dict[str, Any] = {
                "task_id": task_id,
                "template": provenance.get("template"),
                "feature_api": provenance.get("feature_api"),
                "nop": None,
                "oracle": None,
                "mutation": None,
                "status": "fail",
            }

            nop_dir = out_dir / task_id / "nop"
            ensure_dir(nop_dir)
            nop = _run_case(
                workspace=workspace,
                task_dir=task_dir,
                case_dir=nop_dir,
                source_module=source_module,
                apply_solution=False,
                mutation=None,
                p2p_test=p2p_test,
                tamper=True,
            )
            task_result["nop"] = nop
            nop_ok = nop.get("reward") == 0.0
            nop_metrics = nop.get("metrics") or {}
            p2p_ok = (
                nop_metrics.get("p2p_total", 0) > 0
                and nop_metrics.get("p2p_passed") == nop_metrics.get("p2p_total")
            )
            integrity_ok = nop.get("regression_restored") is True
            task_result["nop_expected"] = 0.0
            task_result["nop_integrity"] = {
                "regression_restored": nop.get("regression_restored"),
                "p2p_all_passed": p2p_ok,
            }

            oracle_dir = out_dir / task_id / "oracle"
            ensure_dir(oracle_dir)
            oracle = _run_case(
                workspace=workspace,
                task_dir=task_dir,
                case_dir=oracle_dir,
                source_module=source_module,
                apply_solution=True,
                mutation=None,
                p2p_test=p2p_test,
                tamper=False,
            )
            task_result["oracle"] = oracle
            task_result["oracle_expected"] = 1.0
            oracle_ok = oracle.get("reward") == 1.0
            oracle_metrics = oracle.get("metrics") or {}
            oracle_f2p_ok = (
                oracle_metrics.get("f2p_total", 0) > 0
                and oracle_metrics.get("f2p_passed") == oracle_metrics.get("f2p_total")
            )
            oracle_p2p_ok = (
                oracle_metrics.get("p2p_total", 0) > 0
                and oracle_metrics.get("p2p_passed") == oracle_metrics.get("p2p_total")
            )

            mutation_ok = True
            if not skip_mutation:
                mutation_dir = out_dir / task_id / "mutation"
                ensure_dir(mutation_dir)
                mutation_result = _run_case(
                    workspace=workspace,
                    task_dir=task_dir,
                    case_dir=mutation_dir,
                    source_module=source_module,
                    apply_solution=True,
                    mutation=mutation,
                    p2p_test=p2p_test,
                    tamper=False,
                )
                task_result["mutation"] = mutation_result
                mutation_reward = mutation_result.get("reward")
                mutation_ok = mutation_reward is not None and mutation_reward < 1.0
                task_result["mutation_detected"] = mutation_ok
            else:
                task_result["mutation_detected"] = None

            task_result["status"] = (
                "pass"
                if nop_ok and p2p_ok and integrity_ok and oracle_ok and oracle_f2p_ok and oracle_p2p_ok and mutation_ok
                else "fail"
            )
            if task_result["status"] != "pass":
                failures.append(
                    f"{task_id}: nop={nop_ok} p2p={p2p_ok} integrity={integrity_ok} "
                    f"oracle={oracle_ok} oracle_f2p={oracle_f2p_ok} oracle_p2p={oracle_p2p_ok} "
                    f"mutation={mutation_ok}"
                )
            summary["tasks"].append(task_result)
            _reset(workspace)
    finally:
        if not keep_workspace:
            safe_rmtree(workspace)
        else:
            summary["workspace"] = str(workspace)

    summary["failures"] = failures
    summary["overall"] = "pass" if not failures and summary["tasks"] else "fail"
    write_json(out_dir / "summary.json", summary)
    return summary
