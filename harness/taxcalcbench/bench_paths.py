"""Code and benchmark data live separately. Both CLIs share one cache and report directory."""
from pathlib import Path

HARNESS = Path(__file__).resolve().parent
ROOT = HARNESS.parents[1] / "tests" / "taxcalcbench"
