import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import accountant as bench
from attribution import EQUATIONS, number


LABELS = {number(label): label for label in bench.FIELDS | bench.SUPPORT}


def reference(amounts):
    return {label: amounts.get(k, 0) for k, label in LABELS.items()}


def response(amounts):
    return "\n".join(f"{label} | private notes | {amounts.get(k, 0)}"
                     for k, label in LABELS.items() if amounts.get(k, 0) is not None)


def findings(run):
    return {number(row["line"]): row["attribution"] for row in run["lines"] if not row["exact"]}


class AttributionTest(unittest.TestCase):
    def test_equation_labels_exist_in_template(self):
        for line, (_, parents) in EQUATIONS.items():
            self.assertIn(line, LABELS)
            self.assertTrue(set(parents).issubset(LABELS))

    def test_only_strict_misses_are_attributed(self):
        text = response({"1a": None, "9": "", "10": "oops", "16": None})
        text += f"\n{LABELS['11a']} | repeated | 0"
        run = bench.analyze(text, reference({"1a": 2, "9": 2, "10": 1, "11a": 1}))
        self.assertEqual({k: v["evidence"] for k, v in findings(run).items()},
                         {"1a": "missing", "9": "blank", "10": "invalid", "11a": "duplicate"})
        stats = bench.summarize([run])
        self.assertEqual(stats["attribution"]["mismatches"], {"formatting": 4})
        self.assertEqual((stats["fallback_matches"], stats["within_5"]), (1, 19))

    def test_inconsistent_subtotal_then_correct_subtraction(self):
        run = bench.analyze(response({"33": 40, "34": 40}), reference({}))
        errors = findings(run)
        self.assertEqual(errors["33"]["category"], "calculation")
        self.assertEqual(errors["34"]["from"], ["33"])
        self.assertEqual(errors["34"]["origins"], ["33"])
        self.assertEqual(bench.summarize([run])["attribution"]["distinct_origins"], {"calculation": 1})

    def test_unscored_source_and_multiple_origins(self):
        text = response({"25a": 20, "25b": "", "25d": 20, "26": 5, "33": 25, "34": 25})
        run = bench.analyze(text, reference({}))
        errors = findings(run)
        self.assertEqual(errors["34"]["origins"], ["25a", "26"])
        self.assertEqual(errors["33"]["from"], ["25d", "26"])
        self.assertTrue(run["support_findings"]["25a"]["review"])
        stats = bench.summarize([run, run])
        self.assertEqual(stats["targets"], 38)
        self.assertEqual(stats["attribution"]["mismatches"], {"propagated": 6, "extraction": 2})
        self.assertEqual(stats["attribution"]["distinct_origins"], {"extraction": 4})
        self.assertEqual(stats["attribution"]["origins_by_line"], {"25a": 2, "26": 2})

    def test_rule_review_requires_matching_inputs(self):
        amounts = dict.fromkeys(["16", "18", "22", "24", "37"], 40)
        run = bench.analyze(response(amounts), reference({}))
        errors = findings(run)
        self.assertEqual(errors["16"], {"category": "reasoning", "evidence": "tax_method", "review": True})
        self.assertEqual(errors["37"]["origins"], ["16"])
        self.assertEqual(set(run["support_findings"]), {"18", "22"})
        amounts["15"] = 50
        changed = bench.analyze(response(amounts), reference({}))
        self.assertEqual(findings(changed)["16"]["category"], "unknown")

    def test_ambiguous_equations_stay_unresolved(self):
        for operand in (None, "bad", "0.5"):
            with self.subTest(operand=operand):
                run = bench.analyze(response({"22": operand, "24": 50}), reference({}))
                self.assertEqual(findings(run)["24"]["evidence"], "unusable_operand")
        run = bench.analyze(response({"24": 50}), reference({"24": 1}))
        self.assertEqual(findings(run)["24"]["evidence"], "reference_equation_mismatch")
        run = bench.analyze(response({"24": 50}), dict.fromkeys(bench.FIELDS, 0))
        self.assertEqual(findings(run)["24"]["evidence"], "missing_operands")

    def test_replay_is_redacted_and_never_calls_provider(self):
        case = bench.CASES[0]
        with (tempfile.TemporaryDirectory() as tmp,
              patch.object(bench, "ROOT", Path(tmp)),
              patch.object(bench, "load_manifest", return_value={case: {}}),
              patch.object(bench, "prepare", return_value={}),
              patch.object(bench, "reference", return_value=reference({"1a": 987654})),
              patch.object(bench, "run") as provider,
              patch("sys.argv", ["accountant.py", "--replay", tmp, "--case", case])):
            (Path(tmp) / "prompts").mkdir()
            (Path(tmp) / "prompts/CANARY.txt").write_text("synthetic notice")
            saved = Path(tmp) / f"{case}.md"
            saved.write_text(response({"1a": 123456}))
            bench.main()
            report, = (Path(tmp) / "results").glob("*.json")
            raw = report.read_text()
            for sensitive in (tmp, "private notes", "123456", "987654"):
                self.assertNotIn(sensitive, raw)
            data = json.loads(raw)
            self.assertEqual(data["mode"], "replay")
            self.assertEqual(data["summary"]["attribution"]["mismatches"], {"extraction": 1})
            saved.write_text(" ")
            with self.assertRaisesRegex(ValueError, "Empty saved response"):
                bench.main()
            provider.assert_not_called()
