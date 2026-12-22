from importlib.util import find_spec
import json
import unittest
from unittest.mock import patch

import accountant as bench

if find_spec("inspect_ai"):
    import paired


def proposal(value):
    return "\n".join(f"{label} | sensitive notes | {value if i == 0 else 0}"
                     for i, label in enumerate(bench.FIELDS))


def generated(value):
    return {"text": proposal(value), "latencyMs": 100, "calls": [],
            "turns": [{"servedModel": "gemini-4-carbon",
                       "usage": {"inputTokens": 100, "outputTokens": 10, "totalTokens": 110,
                                 "cachedContentTokens": None, "thoughtsTokens": None}}]}


@unittest.skipUnless(find_spec("inspect_ai"), "Install the Inspect requirements first")
class PairedTest(unittest.TestCase):
    def setUp(self):
        self.inputs = {"demo": {"remainingDataJson": "{}", "pdfs": []}}
        self.expected = {"demo": dict.fromkeys(bench.FIELDS | bench.SUPPORT, 0)}
        self.invoke = self.enterContext(patch.object(paired, "invoke"))

    def run_trial(self, repeats=1):
        report = paired.run(self.inputs, self.expected, True, repeats)
        self.assertNotIn("sensitive notes", json.dumps(report))
        return report

    def test_blinding_manager_inputs_and_costs(self):
        self.invoke.side_effect = [generated(v) for v in (1, 2, 0, 3, 4, 5, 0)]
        report = self.run_trial()
        self.assertTrue(report["complete"])
        calls = self.invoke.call_args_list
        self.assertEqual([c.args[1] for c in calls],
                         ["draft", "self", "manager", "independent", "manager", "assisted", "manager"])
        for c in calls:
            self.assertEqual(c.args[0], self.inputs["demo"])
        self.assertEqual(calls[1].kwargs, {"draft": proposal(1)})
        self.assertEqual(calls[3].kwargs, {})
        self.assertEqual(calls[5].kwargs, {})
        for index, second in [(2, 2), (4, 3), (6, 5)]:
            self.assertEqual(calls[index].kwargs, {"draft": proposal(1), "review": proposal(second)})
        self.assertEqual(report["paired"]["AB"]["fixedReturns"], 1)
        self.assertEqual(report["paired"]["BC"]["brokenLines"], 1)
        self.assertEqual(report["paired"]["BC"]["strictDeltaPerPlanned"], -1)
        self.assertEqual(report["paired"]["CD"]["fixedLines"], 1)
        self.assertEqual(report["experimentUsage"]["estimatedUsd"], 0.0042)
        self.assertEqual(report["byArm"]["B"]["usage"]["estimatedUsd"], 0.0018)
        self.assertEqual(report["byArm"]["B"]["medianGenerationMs"], 300)
        self.assertIsNone(report["byArm"]["C"]["usdPerCorrectReturn"])

    def test_failed_review_keeps_siblings_without_retry_or_fake_score(self):
        failure = {"failure": "empty_response", "turns": [], "calls": []}
        self.invoke.side_effect = [generated(0), failure] + [generated(0) for _ in range(4)]
        report = self.run_trial()
        self.assertFalse(report["complete"])
        self.assertEqual(self.invoke.call_count, 6)
        self.assertEqual(report["trials"][0]["unavailable"], ["B"])
        self.assertEqual(report["byArm"]["B"]["targets"], 0)
        self.assertEqual(report["paired"]["BC"]["pairs"], 0)
        self.assertEqual(report["paired"]["BC"]["strictDeltaPerPlanned"], 1)
        self.assertEqual(report["paired"]["CD"]["pairs"], 1)
        self.assertIsNone(report["experimentUsage"]["estimatedUsd"])
        self.assertEqual(report["experimentUsage"]["knownUsd"], 0.003)

    def test_no_draft_stops_spend_and_retains_the_planned_denominator(self):
        self.invoke.side_effect = [{"failure": "token_limit", "turns": [], "calls": []}]
        report = self.run_trial()
        self.assertEqual(self.invoke.call_count, 1)
        self.assertFalse(report["complete"])
        self.assertEqual(report["byArm"]["A"]["strictPerPlanned"], 0)
        self.assertEqual(report["byArm"]["D"]["returns"], 0)
        self.assertIsNone(report["experimentUsage"]["knownUsd"])

    def test_repeat_order_rotates_and_pairing_uses_fresh_drafts(self):
        self.invoke.side_effect = lambda *_args, **_kwargs: generated(0)
        report = self.run_trial(3)
        self.assertEqual([c.args[1] for c in self.invoke.call_args_list[1::7]],
                         ["self", "independent", "assisted"])
        self.assertEqual(report["paired"]["BC"]["pairs"], 3)
        self.assertEqual(report["uniqueCases"], 1)
        self.assertEqual([t["repeat"] for t in report["trials"]], [1, 2, 3])

    def test_review_and_manager_can_undo_each_other(self):
        self.invoke.side_effect = [generated(v) for v in (0, 1, 0, 0, 1, 0, 0)]
        report = self.run_trial()
        effects = report["reviewEffects"]
        self.assertEqual(effects["B"]["draftToReview"]["brokenReturns"], 1)
        self.assertEqual(effects["B"]["reviewToManager"]["fixedReturns"], 1)
        self.assertEqual(effects["C"]["reviewToManager"]["brokenReturns"], 1)
        self.assertEqual(report["paired"]["AB"]["brokenReturns"], 0)
        self.assertEqual(self.invoke.call_count, 7)

    def test_manager_failure_preserves_the_review(self):
        failure = {"failure": "empty_response", "turns": [], "calls": []}
        self.invoke.side_effect = [generated(1), generated(0), failure] + [generated(0) for _ in range(4)]
        report = self.run_trial()
        effects = report["reviewEffects"]["B"]
        self.assertEqual(effects["draftToReview"]["fixedReturns"], 1)
        self.assertEqual(effects["reviewToManager"]["pairs"], 0)
        self.assertEqual(report["paired"]["AB"]["pairs"], 0)
