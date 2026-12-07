#!/usr/bin/env python3
"""Command line interface for the zod Coding Task Factory.

Examples:

    python3 pipeline/factory.py doctor --repo .
    python3 pipeline/factory.py generate --repo . --out tasks --count 5 --seed pnc-innodata-2026
    python3 pipeline/factory.py validate --repo . --tasks tasks --out evidence/harbor-local
    python3 pipeline/factory.py lint --tasks tasks --out evidence/harbor-lint.json
    python3 pipeline/factory.py report --repo . --tasks tasks --evidence evidence --seed pnc-innodata-2026
    python3 pipeline/factory.py all --repo . --out tasks --evidence evidence --seed pnc-innodata-2026
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from taskfactory import catalog
from taskfactory.generate import generate
from taskfactory.localrun import validate
from taskfactory.repo import doctor, load_repo
from taskfactory.reports import build_reports
from taskfactory.util import FactoryError, run, write_json


def _repo_root(value: str) -> Path:
    return Path(value).resolve()


def _path(value: str) -> Path:
    return Path(value).resolve()


def _template_keys(value: str | None) -> list[str] | None:
    if not value:
        return None
    return [item.strip() for item in value.split(",") if item.strip()]


def _print(data: object) -> None:
    print(json.dumps(data, indent=2, sort_keys=False))


def cmd_doctor(args: argparse.Namespace) -> int:
    repo = load_repo(_repo_root(args.repo), deps=_path(args.deps) if args.deps else None)
    result = doctor(repo, harbor_bin=args.harbor)
    _print(result)
    if getattr(args, "strict", False) and not result["ready_for_probe"]:
        return 1
    return 0


def cmd_generate(args: argparse.Namespace) -> int:
    result = generate(
        repo_root=_repo_root(args.repo),
        out_dir=_path(args.out),
        count=args.count,
        seed=args.seed,
        template_keys=_template_keys(args.templates),
        probe=not args.no_probe,
        clean=not args.no_clean,
        deps=_path(args.deps) if args.deps else None,
        base_commit=args.base_commit,
        tarball=_path(args.tarball) if args.tarball else None,
    )
    _print(
        {
            "out": str(_path(args.out)),
            "seed": result["seed"],
            "probe": result["probe"],
            "tasks": result["templates"],
        }
    )
    return 0


def cmd_validate(args: argparse.Namespace) -> int:
    result = validate(
        repo_root=_repo_root(args.repo),
        tasks_dir=_path(args.tasks),
        out_dir=_path(args.out),
        deps=_path(args.deps) if args.deps else None,
        only=args.only or None,
        skip_mutation=args.skip_mutation,
        keep_workspace=args.keep_workspace,
    )
    _print(
        {
            "out": str(_path(args.out)),
            "overall": result["overall"],
            "failures": result["failures"],
            "tasks": [
                {
                    "task_id": item["task_id"],
                    "status": item["status"],
                    "nop": (item.get("nop") or {}).get("reward"),
                    "oracle": (item.get("oracle") or {}).get("reward"),
                    "mutation": (item.get("mutation") or {}).get("reward"),
                }
                for item in result["tasks"]
            ],
        }
    )
    return 0 if result["overall"] == "pass" else 1


def cmd_lint(args: argparse.Namespace) -> int:
    harbor = args.harbor or shutil.which("harbor")
    if not harbor:
        result = {
            "status": "skipped",
            "reason": "harbor executable not found; install harbor==0.25.x or pass --harbor",
            "tasks": [],
        }
        write_json(_path(args.out), result)
        _print(result)
        return 0
    version = run([harbor, "--version"], check=False)
    task_dirs = sorted(
        path for path in _path(args.tasks).iterdir() if path.is_dir() and (path / "task.toml").is_file()
    )
    tasks = []
    failures = []
    for task_dir in task_dirs:
        lint = run([harbor, "lint", str(task_dir)], check=False, timeout=300)
        status = "pass" if lint.returncode == 0 else "fail"
        if status == "fail":
            failures.append(task_dir.name)
        tasks.append(
            {
                "task_id": task_dir.name,
                "status": status,
                "exit_code": lint.returncode,
                "stdout": (lint.stdout or "").strip(),
                "stderr": (lint.stderr or "").strip(),
            }
        )
    result = {
        "status": "pass" if tasks and not failures else "fail",
        "harbor": harbor,
        "harbor_version": (version.stdout or version.stderr or "").strip(),
        "tasks": tasks,
    }
    write_json(_path(args.out), result)
    _print(
        {
            "status": result["status"],
            "harbor_version": result["harbor_version"],
            "tasks": [{"task_id": item["task_id"], "status": item["status"]} for item in tasks],
        }
    )
    return 0 if result["status"] == "pass" else 1


def cmd_report(args: argparse.Namespace) -> int:
    result = build_reports(
        repo_root=_repo_root(args.repo),
        tasks_dir=_path(args.tasks),
        evidence_dir=_path(args.evidence),
        count=args.count,
        seed=args.seed,
        template_keys=_template_keys(args.templates),
        deps=_path(args.deps) if args.deps else None,
    )
    _print(
        {
            "structure": result["structure"]["overview"],
            "distinctness": result["distinctness"]["summary"],
            "repeatability": {
                "identical": result["repeatability"]["identical"],
                "shipped_matches_fresh_except_probe_fields": result["repeatability"][
                    "shipped_matches_fresh_except_probe_fields"
                ],
            },
            "local": result["local"],
            "harbor_ci": result["harbor_ci"],
        }
    )
    ok = (
        result["structure"]["overview"]["status"] == "pass"
        and result["distinctness"]["summary"]["status"] == "pass"
        and result["repeatability"]["identical"]
        and result["repeatability"]["shipped_matches_fresh_except_probe_fields"]
    )
    return 0 if ok else 1


def cmd_all(args: argparse.Namespace) -> int:
    repo = _repo_root(args.repo)
    print("== doctor ==", file=sys.stderr)
    doctor_result = doctor(load_repo(repo, deps=_path(args.deps) if args.deps else None), harbor_bin=args.harbor)
    _print(doctor_result)

    print("== generate ==", file=sys.stderr)
    generate(
        repo_root=repo,
        out_dir=_path(args.out),
        count=args.count,
        seed=args.seed,
        template_keys=_template_keys(args.templates),
        probe=not args.no_probe,
        clean=not args.no_clean,
        deps=_path(args.deps) if args.deps else None,
        base_commit=args.base_commit,
        tarball=_path(args.tarball) if args.tarball else None,
    )

    print("== validate (local Harbor contract) ==", file=sys.stderr)
    validation = validate(
        repo_root=repo,
        tasks_dir=_path(args.out),
        out_dir=_path(args.evidence) / "harbor-local",
        deps=_path(args.deps) if args.deps else None,
        only=args.only or None,
        skip_mutation=args.skip_mutation,
        keep_workspace=args.keep_workspace,
    )
    _print({"overall": validation["overall"], "failures": validation["failures"]})

    print("== lint ==", file=sys.stderr)
    lint_out = _path(args.evidence) / "harbor-lint.json"
    lint_args = argparse.Namespace(tasks=args.out, out=str(lint_out), harbor=args.harbor)
    try:
        cmd_lint(lint_args)
    except FactoryError as exc:
        print(f"lint skipped: {exc}", file=sys.stderr)

    print("== report ==", file=sys.stderr)
    report_args = argparse.Namespace(
        repo=args.repo,
        tasks=args.out,
        evidence=args.evidence,
        count=args.count,
        seed=args.seed,
        templates=args.templates,
        deps=args.deps,
    )
    report_code = cmd_report(report_args)
    return 0 if validation["overall"] == "pass" and report_code == 0 else 1


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="zod Coding Task Factory (Harbor 0.25)")
    subparsers = parser.add_subparsers(dest="command", required=True)

    def common(sub: argparse.ArgumentParser) -> None:
        sub.add_argument("--repo", default=".", help="Path to the zod checkout or HACKATHON_FINAL submission root")
        sub.add_argument("--deps", default=None, help="Path to an installed node_modules containing .bin/vitest")
        sub.add_argument("--base-commit", default=None, help="Require this baseline commit")
        sub.add_argument("--tarball", default=None, help="Baseline tar.gz (defaults to the submission archive)")

    doctor_parser = subparsers.add_parser("doctor", help="Check the repository, dependencies and tools")
    common(doctor_parser)
    doctor_parser.add_argument("--harbor", default=None, help="Harbor executable (defaults to PATH)")
    doctor_parser.add_argument(
        "--strict",
        action="store_true",
        help="Exit nonzero unless probe dependencies (node_modules) are installed",
    )
    doctor_parser.set_defaults(func=cmd_doctor)

    generate_parser = subparsers.add_parser("generate", help="Generate Harbor task packages")
    common(generate_parser)
    generate_parser.add_argument("--out", default="tasks", help="Output directory (default: tasks)")
    generate_parser.add_argument("--count", type=int, default=5, help="Number of tasks to generate (default: 5)")
    generate_parser.add_argument("--seed", default=None, help="Deterministic template selection seed")
    generate_parser.add_argument("--templates", default=None, help="Comma-separated template keys or task IDs")
    generate_parser.add_argument("--no-probe", action="store_true", help="Skip Vitest probing (manifests stay empty)")
    generate_parser.add_argument("--no-clean", action="store_true", help="Keep existing ZOD-467-* task directories")
    generate_parser.set_defaults(func=cmd_generate)

    validate_parser = subparsers.add_parser("validate", help="Run NOP/Oracle/mutation against the local Harbor contract")
    common(validate_parser)
    validate_parser.add_argument("--tasks", default="tasks", help="Task packages directory")
    validate_parser.add_argument("--out", default="evidence/harbor-local", help="Evidence output directory")
    validate_parser.add_argument("--only", nargs="*", default=None, help="Only validate matching task IDs")
    validate_parser.add_argument("--skip-mutation", action="store_true", help="Skip mutation detection")
    validate_parser.add_argument("--keep-workspace", action="store_true", help="Keep the temporary workspace")
    validate_parser.set_defaults(func=cmd_validate)

    lint_parser = subparsers.add_parser("lint", help="Run harbor lint on every task")
    lint_parser.add_argument("--tasks", default="tasks", help="Task packages directory")
    lint_parser.add_argument("--out", default="evidence/harbor-lint.json", help="Lint report path")
    lint_parser.add_argument("--harbor", default=None, help="Harbor executable (defaults to PATH)")
    lint_parser.set_defaults(func=cmd_lint)

    report_parser = subparsers.add_parser("report", help="Build structure, distinctness, repeatability and compliance reports")
    common(report_parser)
    report_parser.add_argument("--tasks", default="tasks", help="Task packages directory")
    report_parser.add_argument("--evidence", default="evidence", help="Evidence directory")
    report_parser.add_argument("--count", type=int, default=5, help="Task count used for repeatability")
    report_parser.add_argument("--seed", default=None, help="Seed used for repeatability")
    report_parser.add_argument("--templates", default=None, help="Template filter used for repeatability")
    report_parser.set_defaults(func=cmd_report)

    all_parser = subparsers.add_parser("all", help="doctor + generate + validate + lint + report")
    common(all_parser)
    all_parser.add_argument("--out", default="tasks", help="Task packages directory")
    all_parser.add_argument("--evidence", default="evidence", help="Evidence directory")
    all_parser.add_argument("--count", type=int, default=5, help="Number of tasks (default: 5)")
    all_parser.add_argument("--seed", default=None, help="Deterministic template selection seed")
    all_parser.add_argument("--templates", default=None, help="Comma-separated template keys or task IDs")
    all_parser.add_argument("--harbor", default=None, help="Harbor executable (defaults to PATH)")
    all_parser.add_argument("--no-probe", action="store_true", help="Skip Vitest probing")
    all_parser.add_argument("--no-clean", action="store_true", help="Keep existing ZOD-467-* task directories")
    all_parser.add_argument("--only", nargs="*", default=None, help="Only validate matching task IDs")
    all_parser.add_argument("--skip-mutation", action="store_true", help="Skip mutation detection")
    all_parser.add_argument("--keep-workspace", action="store_true", help="Keep the temporary workspace")
    all_parser.set_defaults(func=cmd_all)

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    try:
        return int(args.func(args))
    except FactoryError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2
    except KeyboardInterrupt:
        return 130


if __name__ == "__main__":
    raise SystemExit(main())
