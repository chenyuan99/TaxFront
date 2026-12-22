import json
import unittest
from types import SimpleNamespace
from unittest.mock import patch

import verification as checks


def line(key, amount):
    label = next(label for label, k in checks.LABELS.items() if k == key)
    return f"{label} | private explanation | {amount}"


class VerificationTest(unittest.TestCase):
    def setUp(self):
        self.text = "\n".join((line("12e", "$15,750"), line("15", "100000.00"), line("16", "0")))

    def test_numeric_proposal(self):
        self.assertEqual(checks.proposal_lines(self.text), {"12e": 15750, "15": 100000, "16": 0})

    def test_unusable_values_never_fall_back_to_zero(self):
        for val in ["", "-1", "1,00", "1.10", "NaN", "1e5", "1 | 2", "999999999999999"]:
            with self.subTest(val=val), self.assertRaises(ValueError):
                checks.proposal_lines(self.text.replace("100000.00", val))
        for text in (self.text.split("\n", 1)[1], self.text + "\n" + line("15", "0")):
            with self.assertRaises(ValueError):
                checks.proposal_lines(text)

    @patch("verification.subprocess.run")
    def test_minimal_input_and_rounding(self, run):
        run.return_value = SimpleNamespace(stdout='{"base":15750,"estimate":210.50,"taxYear":2025}')
        self.assertEqual(checks.calculate("single", 2105), [15750, 211])
        self.assertEqual(json.loads(run.call_args.kwargs["input"]),
                         {"filingStatus": "single", "taxableIncome": 2105})
        self.assertEqual(set(run.call_args.kwargs["env"]), {"PATH"})

    @patch("verification.subprocess.run")
    def test_bad_calculator_response(self, run):
        for output in ['{}', '{"taxYear":2024,"base":1,"estimate":2}',
                       '{"taxYear":2025,"base":1,"estimate":null}', '{"taxYear":2025,"base":1,"estimate":-2}',
                       '{"taxYear":2025,"base":1,"estimate":NaN}']:
            with self.subTest(output=output), self.assertRaises(ValueError):
                run.return_value = SimpleNamespace(stdout=output)
                checks.calculate("single", 1)
