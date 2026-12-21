import hashlib
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import accountant as bench


class AccountantTest(unittest.TestCase):
    def test_prompts(self):
        folder = bench.ROOT / "prompts"
        self.assertEqual(len(list(folder.glob("benchmark/*.txt"))), 9)
        self.assertEqual(len(list(folder.glob("taxfront/*.txt"))), 4)
        template = (folder / "benchmark/ty25-us.txt").read_text()
        labels = [line.split("|")[0].strip() for line in template.splitlines()]
        self.assertEqual(len(bench.FIELDS), 19)
        for name in bench.FIELDS:
            self.assertEqual(labels.count(name), 1)

    def test_match_rules_and_zero_fallback(self):
        labels = list(bench.FIELDS)
        response = "\n".join([
            f"{labels[0]} | gross | $1,000",
            f"{labels[1]} | loss | (25)",
            f"{labels[2]} | adjustment | 100",
            f"{labels[2]} | repeated | 100",
            f"{labels[3]} | invalid | NaN",
            f"{labels[4]} | blank | ",
            f"{labels[5]} | explicit zero | 0",
        ])
        expected = dict.fromkeys(labels, 0)
        expected.update({labels[0]: 1005, labels[1]: -25})
        rows = bench.grade(response, expected)
        stats = bench.summarize([{"lines": rows}])
        self.assertEqual(stats["format"], {
            "numeric": 3, "duplicate": 1, "invalid": 1, "blank": 1, "missing": 13,
        })
        self.assertEqual(stats["fallback_matches"], 16)
        self.assertEqual((stats["strict_returns"], stats["lenient_returns"]), (0, 1))
        self.assertEqual((stats["exact"], stats["within_5"]), (18, 19))
        expected[labels[0]] = 1006
        self.assertFalse(bench.grade(response, expected)[0]["within_5"])

    def test_only_verified_inputs_reach_the_bridge(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(bench, "DIRECTORY", Path(tmp)):
            case = bench.CASES[0]
            root = Path(tmp) / case
            (root / "input").mkdir(parents=True)
            files = {}
            for name, content in [("input/test.pdf", b"doc"), ("input/remaining_data.json", b"{}"),
                                  ("output.xml", b"reference")]:
                (root / name).write_bytes(content)
                files[name] = hashlib.sha256(content).hexdigest()
            (root / "input/unrelated.pdf").write_bytes(b"never send")
            self.assertEqual(bench.prepare(case, files), {
                "remainingDataJson": "{}", "pdfs": [{"name": "test.pdf", "base64": "ZG9j"}],
            })
            with self.assertRaisesRegex(ValueError, "federal"):
                bench.prepare("ty25-ca-001", files)
            (root / "input/test.pdf").write_bytes(b"changed")
            with self.assertRaisesRegex(ValueError, "Checksum"):
                bench.prepare(case, files)

    def test_live_report_keeps_scores_without_model_text(self):
        case = bench.CASES[0]
        response = "\n".join(f"{label} | private response | 0" for label in bench.FIELDS)
        with (tempfile.TemporaryDirectory() as tmp,
              patch.object(bench, "ROOT", Path(tmp)),
              patch.object(bench, "load_manifest", return_value={case: {}}),
              patch.object(bench, "prepare", return_value={}),
              patch.object(bench, "reference", return_value=dict.fromkeys(bench.FIELDS, 0)),
              patch.object(bench, "run", return_value={"model": "mock", "pdfs": 1, "text": response}),
              patch("sys.argv", ["accountant.py", "--live", "--case", case])):
            (Path(tmp) / "prompts").mkdir()
            (Path(tmp) / "prompts/CANARY.txt").write_text("synthetic notice")
            bench.main()
            report, = (Path(tmp) / "results").glob("*.json")
            self.assertNotIn("private response", report.read_text())
            self.assertEqual(json.loads(report.read_text())["summary"]["strict_returns"], 1)
