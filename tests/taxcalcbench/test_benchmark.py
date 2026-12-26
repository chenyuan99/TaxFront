import json
import shutil
import tempfile
import unittest
from dataclasses import replace
from pathlib import Path
from unittest.mock import patch

import fixtures
import run
from adapter import corpus, lines, project, scoring


def person(**values):
    return {"age": 40, "is_blind": False, "is_tax_unit_dependent": False, **values}


def household(*people, status="JOINT"):
    return {"year": 2024, "tax_unit": {"filing_status": status}, "people": people}


class ProjectionTests(unittest.TestCase):
    def test_joint_owner_and_wages(self):
        inputs, blocked = project(household(
            person(employment_income=40000, traditional_401k_contributions_desired=1000,
                   taxable_earnings_for_social_security=40000),
            person(self_employment_income=2500, taxable_earnings_for_social_security=3000),
            person(is_tax_unit_dependent=True, employment_income=1000),
        ))
        self.assertEqual(inputs["wagesCents"], 3900000)
        self.assertEqual(inputs["coveredWagesCents"], 300000)
        self.assertEqual(inputs["netProfitCents"], 250000)
        self.assertEqual(set(blocked), {"15", "16"})

    def test_scope_propagates_only_to_affected_lines(self):
        _, dual = project(household(person(self_employment_income=100),
                                    person(sstb_self_employment_income=100)))
        self.assertEqual(set(dual), {"10", "11", "15", "16"})
        _, benefits = project(household(person(social_security=5000), status="SINGLE"))
        self.assertEqual(set(benefits), {"9", "11", "15", "16"})
        _, dividend = project(household(person(qualified_dividend_income=50), status="SINGLE"))
        self.assertEqual(set(dividend), {"16"})

    def test_actual_wasm_and_deduction_units(self):
        inputs, blocked = project(household(
            person(age=68, is_blind=True, employment_income=50000,
                   taxable_interest_income=100.25, early_withdrawal_penalty=10),
            status="SINGLE",
        ))
        self.assertFalse(blocked)
        _, (estimate,) = run.calculate([inputs])
        self.assertEqual(int(estimate["9"]), 5010025)
        self.assertEqual(int(estimate["10"]), 1000)
        self.assertEqual(int(estimate["11"]), 5009025)
        self.assertEqual(int(estimate["12"]), 1850000)
        self.assertEqual(int(estimate["15"]), 3159025)

    def test_missing_reference_and_limitations(self):
        compare = scoring.compare_amount
        self.assertEqual(compare(None, 0)["status"], "absent_reference")
        self.assertEqual(compare(0, 0, limitations=("uncertain",))["status"], "input_or_key_limitation")
        self.assertEqual(compare(0, None, unsupported="credit")["status"], "unsupported")
        self.assertEqual(compare(-1, -0.5)["status"], "exact")
        self.assertEqual(compare(1, 0.49)["status"], "different")

    def test_incomplete_engine_batch_fails(self):
        with patch("run.subprocess.run") as invoke:
            invoke.return_value.stdout = '{"engine": {}, "results": []}'
            with self.assertRaisesRegex(ValueError, "Incomplete"):
                run.calculate([{}])


class CorpusTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cases = corpus.verified_cases(fixtures.CORPUS)

    def test_adapter_digest(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(fixtures, "ADAPTER", Path(tmp)):
            (Path(tmp) / "LICENSE").write_bytes(b"modified")
            with self.assertRaisesRegex(ValueError, "modified"):
                fixtures.check_adapter()

    def test_bad_roster_and_checksum(self):
        with tempfile.TemporaryDirectory() as tmp:
            copy = Path(tmp) / "ty24"
            shutil.copytree(fixtures.CORPUS, copy)
            first = copy / self.cases[0].name
            (first / "input.json").write_bytes(b"{}")
            with self.assertRaisesRegex(ValueError, "checksum"):
                corpus.verified_cases(copy)
            shutil.rmtree(first)
            with self.assertRaisesRegex(ValueError, "roster"):
                corpus.verified_cases(copy)

    def test_reference_is_not_an_engine_input(self):
        first = self.cases[0]
        changed = replace(first, output_xml=(
            b"<Return><ReturnHeader><TaxYr>2024</TaxYr></ReturnHeader>"
            b"<ReturnData><IRS1040/></ReturnData></Return>"
        ))
        with patch.object(run, "calculate", wraps=run.calculate) as calculate:
            _, rows = run.evaluate([first, changed])
            a, b = calculate.call_args.args[0]
            self.assertEqual(a, b)
            self.assertTrue(all(r["reference"] is None for r in rows[len(lines.LINES):]))

    def test_all_targets_accounted_for(self):
        engine, rows = run.evaluate(self.cases)
        self.assertEqual(len(rows), 51 * 19)
        self.assertEqual(len({(r["case"], r["line"]) for r in rows}), len(rows))
        report = run.summarize(engine, rows)
        self.assertEqual(report["returns_excluding_1a"]["returns"], 51)
        self.assertEqual(report["targets_excluding_1a"]["scored"], sum(
            r["line"] != "1a" and r["status"] in {"exact", "different"} for r in rows
        ))
        self.assertTrue(all(r["status"] == "unsupported" for r in rows if r["line"] == "24"))
        self.assertEqual(json.loads(json.dumps(report)), json.loads(run.BASELINE.read_text()))


if __name__ == "__main__":
    unittest.main()
