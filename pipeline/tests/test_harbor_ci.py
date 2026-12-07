from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

from pipeline import harbor_ci


def write_trial(root: Path, reward: float) -> Path:
    trial = root / "job" / "trial"
    trial.mkdir(parents=True, exist_ok=True)
    (trial / "result.json").write_text(
        json.dumps({"verifier_result": {"rewards": {"reward": reward}}})
    )
    return trial


class HarborCiTests(unittest.TestCase):
    def test_trial_level_rewards(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "TASK-nop"
            write_trial(root, 0.0)
            self.assertEqual(harbor_ci.rewards_for_component(root), [0.0])

    def test_job_level_trial_results(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "TASK-oracle"
            root.mkdir()
            (root / "result.json").write_text(
                json.dumps(
                    {
                        "trial_results": [
                            {"verifier_result": {"rewards": {"reward": 1.0}}}
                        ]
                    }
                )
            )
            self.assertEqual(harbor_ci.rewards_for_component(root), [1.0])

    def test_reward_txt_fallback(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "TASK-nop"
            verifier = root / "job" / "trial" / "verifier"
            verifier.mkdir(parents=True)
            (verifier / "reward.txt").write_text("0.0000\n")
            self.assertEqual(harbor_ci.rewards_for_component(root), [0.0])

    def test_assert_passes_and_detects_mismatch(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp)
            write_trial(out / "TASK-nop", 0.0)
            write_trial(out / "TASK-oracle", 1.0)
            self.assertEqual(harbor_ci.assert_task(out, "TASK"), [])
            write_trial(out / "TASK-oracle", 0.25)
            failures = harbor_ci.assert_task(out, "TASK")
            self.assertEqual(len(failures), 1)
            self.assertIn("TASK oracle", failures[0])

    def test_record_summary_and_evidence(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "out"
            evidence = Path(tmp) / "evidence"
            write_trial(out / "TASK-nop", 0.0)
            write_trial(out / "TASK-oracle", 1.0)
            summary = harbor_ci.record(out, evidence)
            self.assertEqual(summary["overall"], "pass")
            self.assertEqual(summary["tasks"][0]["nop"], 0.0)
            self.assertEqual(summary["tasks"][0]["oracle"], 1.0)
            self.assertTrue((evidence / "TASK" / "nop" / "job" / "trial" / "result.json").is_file())
            self.assertTrue((evidence / "summary.json").is_file())


if __name__ == "__main__":
    unittest.main()
