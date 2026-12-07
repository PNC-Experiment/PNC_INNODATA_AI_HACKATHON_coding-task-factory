from __future__ import annotations

import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from taskfactory.catalog import Edit, Template
from taskfactory.generate import apply_edits, make_patch
from taskfactory.util import FactoryError


def sample_template(edits: tuple[Edit, ...]) -> Template:
    return Template(
        key="sample",
        task_id="ZOD-467-999-sample",
        title="Sample",
        family="sample",
        difficulty="easy",
        feature_api="z.sample().demo()",
        p2p_test="packages/zod/src/v4/classic/tests/sample.test.ts",
        absence_markers=("demo(",),
        edits=edits,
        feature_test="// test\n",
        objective="",
        required_api="",
        acceptance=(),
        edge_cases=(),
        mutation_find="old",
        mutation_replace="new",
    )


class GenerationTests(unittest.TestCase):
    def test_apply_edits_requires_unique_anchor(self) -> None:
        template = sample_template((Edit("old", "new"),))
        self.assertEqual(apply_edits("a old b", template), "a new b")
        with self.assertRaises(FactoryError):
            apply_edits("old old", template)
        with self.assertRaises(FactoryError):
            apply_edits("missing", template)

    def test_absence_marker_blocks_existing_feature(self) -> None:
        template = sample_template((Edit("old", "new"),))
        with self.assertRaises(FactoryError):
            apply_edits("old demo( already here", template)

    def test_patch_has_git_headers_and_hunks(self) -> None:
        old = "a\nb\nc\n"
        new = "a\nB\nc\n"
        patch = make_patch("packages/example.ts", old, new)
        self.assertTrue(patch.startswith("diff --git a/packages/example.ts b/packages/example.ts\n"))
        self.assertIn("--- a/packages/example.ts", patch)
        self.assertIn("+++ b/packages/example.ts", patch)
        self.assertIn("@@ -1,3 +1,3 @@", patch)

    def test_generated_patch_applies_with_git(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            target = root / "packages" / "example.ts"
            target.parent.mkdir(parents=True)
            target.write_text("const value = 1;\n", encoding="utf-8")
            subprocess.run(["git", "init", "-q"], cwd=root, check=True)
            subprocess.run(["git", "add", "-A"], cwd=root, check=True)
            subprocess.run(
                ["git", "-c", "user.email=a@b.c", "-c", "user.name=x", "commit", "-qm", "base"],
                cwd=root,
                check=True,
            )
            patch = make_patch(
                "packages/example.ts",
                "const value = 1;\n",
                "const value = 2;\n",
            )
            patch_path = root / "change.patch"
            patch_path.write_text(patch, encoding="utf-8")
            check = subprocess.run(
                ["git", "apply", "--check", str(patch_path)], cwd=root, capture_output=True, text=True
            )
            self.assertEqual(check.returncode, 0, check.stderr)


if __name__ == "__main__":
    unittest.main()
