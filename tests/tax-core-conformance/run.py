"""Compare identical synthetic inputs with Tax-Calculator 6.9.1 and both TaxFront targets."""
from collections import Counter
from dataclasses import dataclass
from decimal import Decimal, ROUND_HALF_UP
from importlib.metadata import version
from pathlib import Path
import subprocess
import sys

import numpy as np
import pandas as pd
from taxcalc import Calculator, Policy, Records
from taxcalc.calcfunctions import SchXYZ

REFERENCE_VERSION = "6.9.1"
RATE_YEARS = (2023, 2024, 2025, 2026)
RETURN_YEARS = (2024, 2025, 2026)
STATUSES = range(1, 6)


@dataclass(frozen=True)
class Case:
    name: str
    operation: str
    year: int
    status: int
    a: int
    b: int
    expected: tuple[int, ...]
    tolerance: tuple[int, ...]

    def line(self) -> str:
        return "\t".join(map(str, (self.name, self.operation, self.year,
                                    self.status, self.a, self.b)))


def cents(value) -> int:
    """Convert reference dollar outputs to comparison cents (half up)."""
    return int((Decimal(str(float(value))) * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def parameter(policy, name):
    return np.asarray(getattr(policy, name)).reshape(-1)


def rate_cases(year, policy):
    rates = [float(parameter(policy, f"II_rt{i}")[0]) for i in range(1, 9)]
    brackets = [parameter(policy, f"II_brk{i}") for i in range(1, 8)]
    standard = parameter(policy, "STD")
    aged = parameter(policy, "STD_Aged")
    for status in STATUSES:
        yield Case(f"deductions-{year}-{status}", "deductions", year, status, 0, 0,
                   (cents(standard[status - 1]), cents(aged[status - 1])), (0, 0))
        inputs = {0, 1, 10_000, 50_000, 100_000, 1_000_000}
        for bracket in brackets:
            # The model has an inert eighth rate and a very large sentinel bound.
            bound = float(bracket[status - 1])
            if 0 < bound < 2_000_000:
                if bound != int(bound):
                    raise ValueError(f"Non-whole-dollar bracket: {year}, {status}, {bound}")
                inputs.update((int(bound) - 1, int(bound), int(bound) + 1))
        for taxable in sorted(inputs):
            expected = cents(SchXYZ(float(taxable), status, *rates, *brackets))
            yield Case(f"ordinary-{year}-{status}-{taxable}", "ordinary", year, status,
                       taxable * 100, 0, (expected,), (0,))


def record(status, wages, profit):
    """Synthetic individual filer, no spouse income, no special deductions or credits modeled."""
    return {
        "MARS": status,
        "age_head": 40,
        "age_spouse": 40 if status == 2 else 0,
        "XTOT": 2 if status in (2, 4, 5) else 1,
        "e00200": wages / 100,
        "e00200p": wages / 100,
        "e00200s": 0.0,
        "e00900": profit / 100,
        "e00900p": profit / 100,
        "e00900s": 0.0,
    }


def return_cases(year, policy):
    wage_base = cents(parameter(policy, "SS_Earnings_c")[0])
    # Taxable wages, covered wages and gross wages are identical in these records.
    scenarios = [
        ("wages", status, wages * 100, 0)
        for status in STATUSES for wages in (60_000, 150_000, 250_000)
    ]
    scenarios.extend(("se", 1, wages, profit) for wages, profit in (
        (0, -100_000), (0, 0), (0, 43_313), (0, 43_314),
        (0, 1_000_000), (0, 10_000_000), (0, 30_000_000),
        (wage_base - 100_000, 10_000_000), (wage_base, 10_000_000),
        (wage_base + 100_000, 10_000_000),
    ))
    data = pd.DataFrame([
        {"RECID": i + 1, **record(status, wages, profit)}
        for i, (_, status, wages, profit) in enumerate(scenarios)
    ])
    records = Records(data=data, start_year=year, gfactors=None, weights=None,
                      adjust_ratios=None)
    calc = Calculator(policy=Policy(), records=records)
    if calc.current_year != year:
        raise ValueError(f"Reference year mismatch: {calc.current_year} != {year}")
    calc.calc_all()
    for i, (operation, status, wages, profit) in enumerate(scenarios):
        if operation == "se":
            # QBI, AMT and credits are outside TaxFront's scope. Compare SE only.
            expected = (wage_base, cents(calc.array("setax")[i]),
                        cents(calc.array("c03260")[i]))
            yield Case(f"se-{year}-{wages}-{profit}", "se", year, status, profit, wages,
                       expected, (0, 1, 1))
        else:
            expected = (wages, cents(calc.array("c00100")[i]),
                        cents(calc.array("standard")[i]), cents(calc.array("c04800")[i]),
                        cents(calc.array("c05200")[i]))
            yield Case(f"wages-{year}-{status}-{wages}", "wages", year, status,
                       wages, 0, expected, (0, 0, 0, 0, 0))


def all_cases():
    if version("taxcalc") != REFERENCE_VERSION:
        raise ValueError("Unexpected Tax-Calculator version")
    policy = Policy()
    for year in RATE_YEARS:
        policy.set_year(year)
        yield from rate_cases(year, policy)
        if year in RETURN_YEARS:
            yield from return_cases(year, policy)


def run_target(command, cases):
    payload = "".join(case.line() + "\n" for case in cases)
    output = subprocess.run(command, input=payload, text=True, capture_output=True,
                            check=True, timeout=120).stdout
    results = {}
    for line in output.splitlines():
        name, *values = line.split("\t")
        if name in results:
            raise ValueError(f"Duplicate result: {name}")
        results[name] = tuple(map(int, values))
    expected_names = {case.name for case in cases}
    if results.keys() != expected_names:
        raise ValueError(f"Missing: {expected_names - results.keys()}; extra: {results.keys() - expected_names}")
    return results


def compare(cases, native, wasm):
    disagreements = []
    for case in cases:
        a, b = native[case.name], wasm[case.name]
        if len(a) != len(case.expected) or a != b:
            disagreements.append(f"{case.name}: native={a}, WASM={b}, expected={case.expected}")
        elif any(abs(actual - expected) > tolerance
                 for actual, expected, tolerance in zip(a, case.expected, case.tolerance)):
            disagreements.append(f"{case.name}: both={a}, oracle={case.expected}, tolerance={case.tolerance}")
    if disagreements:
        raise SystemExit("\n".join(disagreements))
    print(f"PASS: {len(cases)} synthetic cases against Tax-Calculator {REFERENCE_VERSION}")
    print("Exact native/WASM parity; counts:", dict(sorted(Counter(c.operation for c in cases).items())))


def main():
    # Artifacts and executable entrypoints are fixed relative to this script.
    # Synthetic case data is the only input passed to the adapters.
    harness = Path(__file__).resolve().parent
    executable = "tax-core-conformance.exe" if sys.platform == "win32" else "tax-core-conformance"
    cases = list(all_cases())
    if not cases or len({case.name for case in cases}) != len(cases):
        raise ValueError("No cases or duplicate case IDs")
    native = run_target([str(harness / "target" / "debug" / executable)], cases)
    wasm = run_target(["node", str(harness / "wasm.mjs")], cases)
    compare(cases, native, wasm)


if __name__ == "__main__":
    main()
