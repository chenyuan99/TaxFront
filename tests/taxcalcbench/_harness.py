"""Keep existing CLI and test imports pointed at the same implementation."""
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import runpy
import sys

HARNESS = Path(__file__).resolve().parents[2] / "harness" / "taxcalcbench"


def forward(name, filename):
    # Match Python's direct-script lookup order for the runner's sibling imports.
    if sys.path[0] != str(HARNESS):
        sys.path.insert(0, str(HARNESS))
    source = HARNESS / Path(filename).name
    if name == "__main__":
        runpy.run_path(str(source), run_name=name)
        return
    spec = spec_from_file_location(name, source)
    module = module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
