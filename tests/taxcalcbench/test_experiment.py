import argparse
from importlib.util import find_spec
import json
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import accountant as bench

if find_spec("inspect_ai"):
    import experiment


def measured():
    return {"case": bench.CASES[0], "model": "googleai/gemini-2.5-flash",
            "latencyMs": 100, "servedModel": "gemini-3.5-flash-lite",
            "usage": {"inputTokens": 1000, "outputTokens": 90, "thoughtsTokens": 10,
                      "cachedContentTokens": 100, "totalTokens": 1100}}


@unittest.skipUnless(find_spec("inspect_ai"), "Install requirements-inspect.txt for experiment tests")
class ExperimentTest(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(TemporaryDirectory()))
        (self.root / "prompts").mkdir()
        (self.root / "prompts/CANARY.txt").write_text("evaluation only")
        self.enterContext(patch.object(bench, "ROOT", self.root))
        self.case = bench.CASES[0]
        self.args = argparse.Namespace(case=self.case, from_case=None, fetch=False, live=True, concurrency=1, repeats=2, replay=None)
        self.text = "\n".join(f"{label} | sensitive notes | 0" for label in bench.FIELDS)
        data = ([{"pdfs": []}], {self.case: dict.fromkeys(bench.FIELDS, 0)})
        self.preflight = self.enterContext(patch.object(bench, "preflight", return_value=data))
        self.run = self.enterContext(patch.object(bench, "run"))

    def report(self):
        path, = (self.root / "results").glob("*.json")
        raw = path.read_text()
        self.assertNotIn("sensitive notes", raw)
        self.assertNotIn(str(self.root), raw)
        return json.loads(raw)

    def test_pricing_requires_known_model_and_consistent_tokens(self):
        run = measured()
        self.assertEqual(experiment.estimate_usd(run), 0.000523)
        for version in ("gemini-4-carbon", "gemini-4-carbon-001"):
            self.assertEqual(experiment.estimate_usd({**run, "servedModel": version}), 0.00562)
        for version in (None, "gemini-3.5-flash", "gemini-4-carbon-preview", "other"):
            self.assertIsNone(experiment.estimate_usd({**run, "servedModel": version}))
        for field, value in (("totalTokens", 1000), ("cachedContentTokens", 1500), ("inputTokens", None)):
            self.assertIsNone(experiment.estimate_usd({**run, "usage": {**run["usage"], field: value}}))

    def test_pairs_and_redaction(self):
        self.run.side_effect = [{**measured(), "text": self.text},
                                {**measured(), "text": self.text, "servedModel": None}]
        experiment.execute(self.args)
        report = self.report()
        self.assertTrue(report["complete"])
        self.assertEqual([r["repeat"] for r in report["runs"]], [1, 2])
        self.assertEqual(report["summary"]["strict_returns"], 2)
        measurements = report["summary"]["measurements"]
        self.assertEqual(measurements["totalTokens"], 2200)
        self.assertEqual(measurements["pricedTrials"], 1)
        self.assertIsNone(measurements["estimatedUsd"])
        self.assertEqual(self.run.call_count, 2)
        self.run.assert_called_with(self.case, {"pdfs": []}, True)

    def test_concurrent_trials_stay_paired(self):
        self.args.concurrency = 2
        self.run.side_effect = lambda *_: {**measured(), "text": self.text}
        experiment.execute(self.args)
        self.assertEqual([r["repeat"] for r in self.report()["runs"]], [1, 2])

    def test_interrupted_run_is_partial_without_retry(self):
        self.run.side_effect = [{**measured(), "text": self.text}, RuntimeError("unavailable")]
        with self.assertRaises(RuntimeError):
            experiment.execute(self.args)
        report = self.report()
        self.assertFalse(report["complete"])
        self.assertEqual((report["plannedTrials"], report["summary"]["returns"]), (2, 1))
        self.assertEqual(self.run.call_count, 2)

    def test_resume_suffix_continues_past_a_failed_request(self):
        self.args.case = None
        self.args.from_case = "ty25-us-003"
        self.args.repeats = 1
        cases = bench.CASES[2:]
        self.preflight.return_value = ([{} for _ in cases],
                                       {case: dict.fromkeys(bench.FIELDS, 0) for case in cases})

        def attempt(case, _payload, _live):
            if case == cases[1]:
                raise subprocess.CalledProcessError(20, "sensitive notes")
            return {**measured(), "case": case, "text": self.text}

        self.run.side_effect = attempt
        with self.assertRaisesRegex(RuntimeError, "incomplete"):
            experiment.execute(self.args)
        self.preflight.assert_called_once_with(cases, False)
        self.assertCountEqual([call.args[0] for call in self.run.call_args_list], cases)
        report = self.report()
        self.assertFalse(report["complete"])
        self.assertEqual(report["unscoredTrials"], [
            {"case": cases[1], "repeat": 1, "reason": "empty_response"}])
        self.assertEqual((report["plannedTrials"], report["summary"]["returns"]), (8, 7))

    def test_all_failed_trials_have_no_accuracy_or_cost_measurements(self):
        self.run.side_effect = subprocess.TimeoutExpired("sensitive notes", 1)
        with self.assertRaisesRegex(RuntimeError, "incomplete"):
            experiment.execute(self.args)
        report = self.report()
        self.assertEqual(report["runs"], [])
        self.assertIsNone(report["summary"]["measurements"])
        self.assertEqual([t["reason"] for t in report["unscoredTrials"]], ["timeout"] * 2)

    def test_preflight_failure_stops_before_generation(self):
        self.preflight.side_effect = ValueError("Checksum mismatch")
        with self.assertRaisesRegex(ValueError, "Checksum"):
            experiment.execute(self.args)
        self.run.assert_not_called()

    def test_dry_run_produces_no_scores(self):
        self.args.live = False
        self.args.repeats = 1
        self.run.return_value = {"case": self.case, "pdfs": 1, "model": "googleai/gemini-4-carbon"}
        experiment.execute(self.args)
        self.run.assert_called_once_with(self.case, {"pdfs": []}, False)
        self.assertFalse((self.root / "results").exists())

    def test_replay_has_no_provider_or_generation_metrics(self):
        self.args.live = False
        self.args.replay = self.root
        self.args.repeats = 1
        (self.root / f"{self.case}.md").write_text(self.text)
        experiment.execute(self.args)
        self.run.assert_not_called()
        report = self.report()
        self.assertEqual(report["arm"], "external")
        self.assertEqual(report["summary"]["exact"], 19)
        self.assertNotIn("measurements", report["summary"])
