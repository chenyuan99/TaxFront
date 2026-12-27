"""Exercise the pinned checker and real Duvet against disposable filing fixtures."""

from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest


SPEC = "openspec/specs/tax-filing/spec.md"
QUOTE = "The guide MUST show the form."
TARGET = SPEC + "#requirement-form-link"


class FilingExtraction(unittest.TestCase):
    def test_matching_quotes(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            for folder in (".duvet", "duvet-report", "frontend/src", "openspec/specs/tax-filing"):
                (root / folder).mkdir(parents=True)
            shutil.copy(".duvet/config.toml", root / ".duvet")
            baseline = root / "expected.jsonl"
            baseline.write_text(
                f'["{TARGET}", "Requirement: Form link", "MUST", "{QUOTE}"]\n',
                encoding="utf-8",
            )

            def check(*args):
                return subprocess.run(
                    [sys.executable, "-I", CHECKER, "--baseline", baseline.name, *args],
                    cwd=root, text=True, capture_output=True,
                )

            def report(quote, extra=""):
                generated = root / ".duvet/requirements"
                if generated.exists():
                    shutil.rmtree(generated)
                snapshot = root / "duvet-report/snapshot.txt"
                snapshot.unlink(missing_ok=True)
                (root / SPEC).write_text(
                    "# Filing\n\n## Requirements\n\n### Requirement: Form link\n\n"
                    f"{quote}{extra}\n\n#### Scenario: Selected\n\n"
                    "- **WHEN** selected\n- **THEN** the form appears\n",
                    encoding="utf-8",
                )
                for name, role in [("guide.ts", ""), ("guide.test.ts", "//= type=test\n")]:
                    (root / "frontend/src" / name).write_text(
                        f"//= {TARGET}\n{role}//# {quote}\n", encoding="utf-8",
                    )
                subprocess.run(["duvet", "report", "--ci=false"], cwd=root, check=True)
                return snapshot.read_text(encoding="utf-8")

            self.assertIn("TEXT[!MUST,implementation,test]", report(QUOTE))
            clean = check()
            self.assertEqual(clean.returncode, 0, clean.stderr)

            lower = QUOTE.replace("MUST", "must")
            self.assertNotIn("TEXT[!MUST", report(lower))
            advisory = check("--advisory")
            self.assertEqual(advisory.returncode, 0, advisory.stderr)
            self.assertIn("body needs uppercase", advisory.stderr)
            self.assertIn(f'lost or changed: ["{TARGET}"', advisory.stderr)
            self.assertEqual(check().returncode, 1)

            # Same count, heading and strength, different obligation.
            report(lower, "\n\nThe guide SHALL show help.")
            swapped = check("--advisory")
            self.assertEqual(swapped.returncode, 0, swapped.stderr)
            self.assertIn("matched Duvet quotes: 1", swapped.stderr)
            self.assertIn(f'lost or changed: ["{TARGET}"', swapped.stderr)
            self.assertIn(f'new or changed: ["{TARGET}"', swapped.stderr)
            self.assertIn("The guide SHALL show help.", swapped.stderr)
            self.assertEqual(check("--advisory", "--duvet", "./missing").returncode, 2)


if __name__ == "__main__":
    CHECKER = sys.argv.pop()
    unittest.main()
