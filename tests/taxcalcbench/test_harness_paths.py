"""The compatibility scripts must work outside the repository's working directory."""

from importlib.util import find_spec
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest

import accountant
import fixtures
import see


class HarnessPathsTest(unittest.TestCase):
    def test_code_moved_but_data_is_shared(self):
        data = Path(__file__).resolve().parent
        code = data.parents[1] / "harness" / "taxcalcbench"
        for module in (accountant, fixtures, see):
            self.assertEqual(Path(module.__file__).resolve().parent, code)
            self.assertEqual(module.ROOT, data)
        self.assertEqual(fixtures.CACHE, data / ".cache")
        self.assertEqual(see.CACHE, fixtures.CACHE / "see")

    def test_both_paths_offer_the_same_offline_commands(self):
        scripts = ["accountant.py", "see.py"]
        if find_spec("inspect_ai"):
            scripts.extend(["experiment.py", "paired.py", "codex_local.py"])
        with TemporaryDirectory() as cwd:
            for script in scripts:
                with self.subTest(script=script):
                    outputs = [subprocess.run([sys.executable, str(folder / script), "--help"],
                                              cwd=cwd, capture_output=True, check=True, timeout=45).stdout
                               for folder in (accountant.HARNESS, accountant.ROOT)]
                    self.assertIn(b"--help", outputs[0])
                    self.assertEqual(*outputs)
