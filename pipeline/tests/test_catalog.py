from __future__ import annotations

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from taskfactory import catalog
from taskfactory.util import FactoryError


class CatalogTests(unittest.TestCase):
    def test_ids_and_keys_are_unique(self) -> None:
        ids = [template.task_id for template in catalog.CATALOG]
        keys = [template.key for template in catalog.CATALOG]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertEqual(len(keys), len(set(keys)))

    def test_task_ids_follow_the_contract(self) -> None:
        for template in catalog.CATALOG:
            self.assertRegex(template.task_id, r"^ZOD-467-\d{3}-[a-z0-9-]+$")
            self.assertTrue(template.edits)
            self.assertTrue(template.feature_test)
            self.assertTrue(template.acceptance)
            self.assertTrue(template.edge_cases)
            self.assertIn("z.", template.feature_test)
            self.assertIn("z.", template.required_api)
            self.assertIn(template.feature_api.split("(")[0].split(".")[-1], template.feature_test)
            self.assertTrue(template.p2p_test.endswith(".test.ts"))
            self.assertNotIn("/", template.key)
            self.assertTrue(template.mutation_find)
            self.assertNotEqual(template.mutation_find, template.mutation_replace)

    def test_every_family_is_covered(self) -> None:
        families = {template.family for template in catalog.CATALOG}
        self.assertGreaterEqual(len(families), 5)
        self.assertEqual(set(catalog.FAMILIES), families)

    def test_selection_uses_unique_families(self) -> None:
        selected = catalog.select_templates(5, "pnc-test-seed", None)
        self.assertEqual(len(selected), 5)
        self.assertEqual(len({template.family for template in selected}), 5)
        ids = [template.task_id for template in selected]
        self.assertEqual(len(ids), len(set(ids)))

    def test_explicit_template_selection(self) -> None:
        selected = catalog.select_templates(
            2, None, ["number-clamp", "ZOD-467-005-map-invert"]
        )
        self.assertEqual([template.key for template in selected], ["number-clamp", "map-invert"])

    def test_unknown_template_is_rejected(self) -> None:
        with self.assertRaises(FactoryError):
            catalog.select_templates(1, None, ["does-not-exist"])

    def test_selection_is_deterministic_for_a_seed(self) -> None:
        first = [template.task_id for template in catalog.select_templates(5, "repeat-me", None)]
        second = [template.task_id for template in catalog.select_templates(5, "repeat-me", None)]
        self.assertEqual(first, second)


if __name__ == "__main__":
    unittest.main()
