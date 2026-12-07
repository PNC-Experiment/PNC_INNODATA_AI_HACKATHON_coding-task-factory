from __future__ import annotations

import json
import sys
import tomllib
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from taskfactory.repo import DEFAULT_COMMIT

ROOT = Path(__file__).resolve().parents[2]
TASKS = ROOT / "tasks"


class ShippedTaskTests(unittest.TestCase):
    def task_dirs(self) -> list[Path]:
        if not TASKS.is_dir():
            self.skipTest("tasks/ is not present")
        dirs = sorted(path for path in TASKS.iterdir() if path.is_dir() and (path / "task.toml").is_file())
        self.assertTrue(dirs, "no generated task packages found")
        return dirs

    def test_required_files_and_manifests(self) -> None:
        for task_dir in self.task_dirs():
            required = [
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
            ]
            for relative in required:
                self.assertTrue((task_dir / relative).is_file(), f"{task_dir.name}: missing {relative}")
            f2p = json.loads((task_dir / "tests" / "fail_to_pass.json").read_text(encoding="utf-8"))
            p2p = json.loads((task_dir / "tests" / "pass_to_pass.json").read_text(encoding="utf-8"))
            self.assertTrue(f2p, f"{task_dir.name}: empty F2P manifest")
            self.assertTrue(p2p, f"{task_dir.name}: empty P2P manifest")
            self.assertEqual(len(f2p), len(set(f2p)))
            self.assertEqual(len(p2p), len(set(p2p)))

    def test_task_config(self) -> None:
        for task_dir in self.task_dirs():
            config = tomllib.loads((task_dir / "task.toml").read_text(encoding="utf-8"))
            self.assertEqual(config.get("schema_version"), "1.4")
            metadata = config["metadata"]
            self.assertEqual(metadata["base_commit"], DEFAULT_COMMIT)
            self.assertEqual(metadata["license"], "MIT")
            self.assertEqual(metadata["harbor"]["lint"]["ignore"], ["shared-verifier"])
            self.assertEqual(config["environment"]["network_mode"], "no-network")
            self.assertEqual(config["verifier"]["network_mode"], "no-network")
            self.assertEqual(
                metadata["f2p_count"],
                len(json.loads((task_dir / "tests" / "fail_to_pass.json").read_text(encoding="utf-8"))),
            )
            self.assertEqual(
                metadata["p2p_count"],
                len(json.loads((task_dir / "tests" / "pass_to_pass.json").read_text(encoding="utf-8"))),
            )

    def test_instruction_sections(self) -> None:
        headings = (
            "## Repository and baseline",
            "## Objective",
            "## Required behavior and API",
            "## Acceptance criteria",
            "## Edge cases",
            "## Constraints",
        )
        for task_dir in self.task_dirs():
            instruction = (task_dir / "instruction.md").read_text(encoding="utf-8")
            for heading in headings:
                self.assertIn(heading, instruction, f"{task_dir.name}: missing {heading}")

    def test_test_script_contract(self) -> None:
        for task_dir in self.task_dirs():
            script = (task_dir / "tests" / "test.sh").read_text(encoding="utf-8")
            self.assertIn('REPO_ROOT="${HARBOR_REPO_ROOT:-/repo}"', script)
            self.assertIn('TESTS_ROOT="${HARBOR_TESTS_ROOT:-/tests}"', script)
            self.assertIn('LOGS_ROOT="${HARBOR_LOGS_ROOT:-/logs}"', script)
            self.assertIn("reward.txt", script)
            self.assertIn("regression", script)
            self.assertTrue((task_dir / "tests" / "regression").is_dir())


if __name__ == "__main__":
    unittest.main()
