import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import see


def page(count=20):
    return "".join(
        f"<p><strong>{n}.&nbsp;</strong>Practice question<br>continued</p>"
        "<p>A. Alpha<br>B. Bravo<br>C Charlie<br>D. Delta</p>"
        "<p><strong>Key:</strong>&nbsp;C<br><strong>References:</strong> hidden reference</p>"
        for n in range(1, count + 1))


class PracticeTest(unittest.TestCase):
    def setUp(self):
        folder = Path(self.enterContext(TemporaryDirectory()))
        self.enterContext(patch.object(see, "CACHE", folder))
        self.enterContext(patch.object(see, "ROOT", folder))
        self.generate = self.enterContext(patch.object(see, "generate"))
        self.enterContext(patch.dict(see.PINS, dict.fromkeys(see.PARTS, see.digest(see.parse(page())))))
        for part in see.PARTS:
            (folder / f"part-{part}.html").write_text(page())

    def test_default_dry_run_is_offline_and_has_no_scores(self):
        with patch.object(sys, "argv", ["see.py"]), patch.object(see, "urlopen") as download:
            see.main()
        download.assert_not_called()
        self.generate.assert_not_called()
        self.assertFalse((see.ROOT / "results").exists())
        prompts, keys = see.prepare(see.PARTS)
        self.assertEqual(len(prompts), 60)
        self.assertEqual(set(prompts), set(keys))
        for prompt in prompts.values():
            self.assertIn("continued", prompt)
            self.assertIn("C Charlie", prompt)
            self.assertNotIn("Key:", prompt)
            self.assertNotIn("hidden reference", prompt)

    def test_changed_source_or_missing_choice_fails_before_any_request(self):
        (see.CACHE / "part-3.html").write_text(page().replace("Alpha", "Other"))
        with self.assertRaisesRegex(ValueError, "changed"):
            see.prepare(see.PARTS)
        malformed = page().replace("A. Alpha", "")
        with self.assertRaisesRegex(ValueError, "Malformed"):
            see.parse(malformed)
        self.generate.assert_not_called()

    def test_selection_and_live_telemetry_exclude_private_fields(self):
        prompts, keys = see.prepare([2], question=17)
        self.assertEqual(list(prompts), ["see-2-17"])
        self.generate.return_value = {"text": " C\n", "model": "example", "servedModel": "example",
                                      "latencyMs": 20, "usage": {}, "debug": "sensitive notes"}
        report = see.evaluate(prompts, keys)
        self.generate.assert_called_once_with(prompts["see-2-17"])
        self.assertEqual(report["parts"]["Businesses"]["accuracy"], 1)
        self.assertNotIn("sensitive notes", json.dumps(report))
        self.assertNotIn("text", report["results"][0])

    def test_replay_keeps_missing_and_invalid_in_denominator(self):
        prompts, keys = see.prepare([1])
        report = see.evaluate(prompts, keys, {"see-1-01": "C", "see-1-02": "D",
                                              "see-1-03": "C or A"})
        self.assertEqual(report["overall"], {"correct": 1, "incorrect": 1, "invalid": 1,
                                             "missing": 17, "accuracy": 0.05, "questions": 20})
        self.assertNotIn("C or A", json.dumps(report))
        with self.assertRaises(ValueError):
            see.evaluate(prompts, keys, {"unrelated": "A"})
        self.generate.assert_not_called()

    def test_provider_failure_is_missing_without_retry(self):
        self.generate.side_effect = subprocess.TimeoutExpired("mock", 10)
        report = see.evaluate(*see.prepare([3], question=1))
        self.assertEqual(report["overall"]["missing"], 1)
        self.generate.assert_called_once()
