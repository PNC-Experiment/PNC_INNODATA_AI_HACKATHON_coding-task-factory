from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from taskfactory import reports


class ReportTests(unittest.TestCase):
    def test_harbor_ci_status_reader(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            evidence = Path(tmp)
            target = evidence / "harbor-ci" / "summary.json"
            target.parent.mkdir(parents=True)
            target.write_text(
                json.dumps(
                    {
                        "tasks": [
                            {"task_id": "a", "status": "pass"},
                            {"task_id": "b", "status": "fail"},
                        ]
                    }
                ),
                encoding="utf-8",
            )
            self.assertEqual(reports._status_from_harbor_ci(evidence), {"a": "pass", "b": "fail"})

    def test_local_status_reader(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            evidence = Path(tmp)
            target = evidence / "harbor-local" / "summary.json"
            target.parent.mkdir(parents=True)
            target.write_text(
                json.dumps({"tasks": [{"task_id": "a", "status": "pass"}]}),
                encoding="utf-8",
            )
            self.assertEqual(reports._status_from_local(evidence), {"a": "pass"})

    def test_missing_evidence_is_empty(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            evidence = Path(tmp)
            self.assertEqual(reports._status_from_harbor_ci(evidence), {})
            self.assertEqual(reports._status_from_local(evidence), {})


if __name__ == "__main__":
    unittest.main()
