from __future__ import annotations

import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from taskfactory.generate import CHECK_REWARD_JS


def vitest_json(results: dict[str, str]) -> dict:
    return {
        "testResults": [
            {
                "assertionResults": [
                    {"fullName": name, "status": status} for name, status in results.items()
                ]
            }
        ]
    }


@unittest.skipUnless(shutil.which("node"), "node is required for reward contract tests")
class RewardTests(unittest.TestCase):
    def run_reward(
        self,
        f2p_results: dict[str, str],
        p2p_results: dict[str, str],
        f2p_expected: list[str],
        p2p_expected: list[str],
    ) -> tuple[str, dict | None]:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            script = root / "check_reward.mjs"
            script.write_text(CHECK_REWARD_JS, encoding="utf-8")
            (root / "f2p.json").write_text(json.dumps(vitest_json(f2p_results)), encoding="utf-8")
            (root / "p2p.json").write_text(json.dumps(vitest_json(p2p_results)), encoding="utf-8")
            (root / "f2p-expected.json").write_text(json.dumps(f2p_expected), encoding="utf-8")
            (root / "p2p-expected.json").write_text(json.dumps(p2p_expected), encoding="utf-8")
            metrics = root / "metrics.json"
            result = subprocess.run(
                [
                    "node",
                    str(script),
                    str(root / "f2p.json"),
                    str(root / "p2p.json"),
                    str(root / "f2p-expected.json"),
                    str(root / "p2p-expected.json"),
                    str(metrics),
                ],
                capture_output=True,
                text=True,
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            return result.stdout.strip(), json.loads(metrics.read_text(encoding="utf-8"))

    def test_all_pass_gives_one(self) -> None:
        reward, metrics = self.run_reward(
            {"a": "passed", "b": "passed"},
            {"p1": "passed", "p2": "passed"},
            ["a", "b"],
            ["p1", "p2"],
        )
        self.assertEqual(reward, "1.0000")
        self.assertEqual(metrics["f2p_passed"], 2)
        self.assertEqual(metrics["p2p_passed"], 2)

    def test_any_p2p_failure_gives_zero(self) -> None:
        reward, _ = self.run_reward(
            {"a": "passed"},
            {"p1": "failed", "p2": "passed"},
            ["a"],
            ["p1", "p2"],
        )
        self.assertEqual(reward, "0.0000")

    def test_partial_f2p_gives_fraction(self) -> None:
        reward, metrics = self.run_reward(
            {"a": "passed", "b": "failed", "c": "passed", "d": "missing"},
            {"p1": "passed"},
            ["a", "b", "c", "d"],
            ["p1"],
        )
        self.assertEqual(reward, "0.5000")
        self.assertEqual(metrics["f2p_passed"], 2)
        self.assertEqual(metrics["f2p_total"], 4)

    def test_missing_feature_results_gives_zero(self) -> None:
        reward, _ = self.run_reward(
            {},
            {"p1": "passed"},
            ["a", "b"],
            ["p1"],
        )
        self.assertEqual(reward, "0.0000")

    def test_empty_manifests_give_zero(self) -> None:
        reward, _ = self.run_reward({}, {}, [], [])
        self.assertEqual(reward, "0.0000")


if __name__ == "__main__":
    unittest.main()
