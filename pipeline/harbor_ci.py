"""Assert and record real Harbor CI evidence.

Harbor 0.25 writes a trial-level ``result.json`` inside each trial directory.
The job-level ``result.json`` intentionally omits ``trial_results``
(``exclude_trial_results=True``), so CI must read trial results directly.
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import pathlib
import shutil
import sys

EXPECTED = {"nop": 0.0, "oracle": 1.0}
VERIFIER_FILES = (
    "reward.txt",
    "metrics.json",
    "f2p.log",
    "p2p.log",
    "integrity.log",
    "failures.log",
)


def _load(path: pathlib.Path):
    try:
        return json.loads(path.read_text())
    except Exception:
        return None


def _trial_payloads(root: pathlib.Path) -> list[dict]:
    trial_payloads: list[dict] = []
    job_payloads: list[dict] = []
    for path in sorted(root.rglob("result.json")):
        data = _load(path)
        if not isinstance(data, dict):
            continue
        if "trial_results" in data:
            job_payloads.append(data)
        elif "verifier_result" in data:
            trial_payloads.append(data)
    if trial_payloads:
        return trial_payloads
    return [
        trial
        for data in job_payloads
        for trial in (data.get("trial_results") or [])
        if isinstance(trial, dict)
    ]


def rewards_for_component(root: pathlib.Path) -> list[float]:
    rewards: list[float] = []
    for trial in _trial_payloads(root):
        verifier = trial.get("verifier_result") or {}
        values = verifier.get("rewards") or {}
        value = values.get("reward")
        if value is not None:
            rewards.append(float(value))
    if rewards:
        return rewards
    for path in sorted(root.rglob("reward.txt")):
        try:
            rewards.append(float(path.read_text().strip()))
        except ValueError:
            continue
    return rewards


def assert_task(out: pathlib.Path, task: str) -> list[str]:
    failures: list[str] = []
    for kind, expected in EXPECTED.items():
        root = out / f"{task}-{kind}"
        rewards = rewards_for_component(root)
        print(f"{kind}: {rewards}")
        if not rewards or any(value != expected for value in rewards):
            failures.append(
                f"{task} {kind}: expected {expected}, got {rewards}"
            )
    return failures


def _copy_evidence(case_root: pathlib.Path, target: pathlib.Path) -> None:
    for path in sorted(case_root.rglob("result.json")):
        relative = path.relative_to(case_root)
        destination = target / relative
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(path, destination)
    verifier_dirs = sorted(case_root.rglob("verifier"))
    for index, verifier_dir in enumerate(verifier_dirs):
        destination = target / f"verifier-{index}"
        destination.mkdir(parents=True, exist_ok=True)
        for name in VERIFIER_FILES:
            source = verifier_dir / name
            if source.is_file():
                shutil.copy2(source, destination / name)


def record(out: pathlib.Path, evidence: pathlib.Path) -> dict:
    shutil.rmtree(evidence, ignore_errors=True)
    evidence.mkdir(parents=True, exist_ok=True)
    tasks = sorted(
        {path.name.rsplit("-", 1)[0] for path in out.glob("*-nop") if path.is_dir()}
    )
    run_url = (
        f"{__import__('os').environ.get('GITHUB_SERVER_URL', 'https://github.com')}/"
        f"{__import__('os').environ.get('GITHUB_REPOSITORY', '')}/actions/runs/"
        f"{__import__('os').environ.get('GITHUB_RUN_ID', '')}"
    )
    summary = {
        "generated_at": dt.datetime.now(dt.timezone.utc).isoformat(),
        "source": "GitHub Actions real Harbor 0.25 run",
        "workflow_run": run_url,
        "tasks": [],
    }
    failures: list[str] = []
    for task in tasks:
        item = {"task_id": task, "nop": None, "oracle": None, "status": "fail"}
        for kind in ("nop", "oracle"):
            case_root = out / f"{task}-{kind}"
            rewards = rewards_for_component(case_root)
            _copy_evidence(case_root, evidence / task / kind)
            item[kind] = rewards[0] if len(rewards) == 1 else rewards
            expected = EXPECTED[kind]
            if not rewards or any(value != expected for value in rewards):
                failures.append(f"{task} {kind}: {rewards}")
        item["status"] = (
            "pass" if item["nop"] == 0.0 and item["oracle"] == 1.0 else "fail"
        )
        summary["tasks"].append(item)
    summary["overall"] = "pass" if summary["tasks"] and not failures else "fail"
    summary["failures"] = failures
    (evidence / "summary.json").write_text(json.dumps(summary, indent=2) + "\n")
    return summary


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    subparsers = parser.add_subparsers(dest="command", required=True)
    assert_parser = subparsers.add_parser("assert", help="assert NOP/Oracle rewards")
    assert_parser.add_argument("--out", default="out")
    assert_parser.add_argument("--task", required=True)
    record_parser = subparsers.add_parser("record", help="record CI evidence")
    record_parser.add_argument("--out", default="out")
    record_parser.add_argument("--evidence", default="evidence/harbor-ci")
    args = parser.parse_args(argv)

    if args.command == "assert":
        failures = assert_task(pathlib.Path(args.out), args.task)
        for failure in failures:
            print(f"::error::{failure}")
        return 1 if failures else 0

    summary = record(pathlib.Path(args.out), pathlib.Path(args.evidence))
    print(json.dumps(summary, indent=2))
    return 0 if summary["overall"] == "pass" else 1


if __name__ == "__main__":
    sys.exit(main())
