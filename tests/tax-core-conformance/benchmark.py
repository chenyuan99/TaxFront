"""Steady-state measurements of comparable calculation components, not full returns."""
from collections import defaultdict
from importlib.metadata import version
import json
import math
from pathlib import Path
from statistics import median
import subprocess
import sys
from time import perf_counter_ns

import numpy as np
import pandas as pd
from numba import njit
from taxcalc import Policy, Records
from taxcalc.calcfunctions import EI_PayrollTax, SchXYZ

YEAR = 2026
RATE_COUNT = 200_000
SE_COUNT = 20_000
TRIALS = 7


@njit
def compiled_rate_batch(incomes, statuses, rates, bounds):
    checksum = 0
    for i in range(len(incomes)):
        tax = SchXYZ(incomes[i], statuses[i],
                     rates[0], rates[1], rates[2], rates[3], rates[4],
                     rates[5], rates[6], rates[7],
                     bounds[0], bounds[1], bounds[2], bounds[3],
                     bounds[4], bounds[5], bounds[6])
        checksum += int(np.rint(tax * 100))
    return checksum


def measure(target, component, count, work):
    for _ in range(2):
        work()
    samples = []
    for _ in range(TRIALS):
        start = perf_counter_ns()
        checksum = int(work())
        samples.append((target, component, count, (perf_counter_ns() - start) / 1e6, checksum))
    return samples


def reference_samples():
    if version("taxcalc") != "6.9.1":
        raise ValueError("Unexpected reference version")
    policy = Policy()
    policy.set_year(YEAR)
    rates = np.asarray([getattr(policy, f"II_rt{i}")[0] for i in range(1, 9)], dtype=np.float64)
    bounds = np.asarray([getattr(policy, f"II_brk{i}")[0] for i in range(1, 8)], dtype=np.float64)
    incomes = np.asarray([i * 7919 % 1_000_001 for i in range(RATE_COUNT)], dtype=np.float64)
    statuses = np.asarray([i % 5 + 1 for i in range(RATE_COUNT)], dtype=np.int64)
    scalar_inputs = list(zip(incomes.tolist(), statuses.tolist()))
    parameters = (*rates.tolist(), *bounds)

    def scalar_rates():
        return sum(int(round(SchXYZ(income, status, *parameters) * 100))
                   for income, status in scalar_inputs)

    samples = measure("python-numba-scalar", "rate", RATE_COUNT, scalar_rates)
    samples += measure("numba-compiled-batch", "rate", RATE_COUNT,
                       lambda: compiled_rate_batch(incomes, statuses, rates, bounds))

    profits = np.asarray([(i * 7 % 19 - 2) * 20_000 for i in range(SE_COUNT)], dtype=np.float64)
    wages = np.asarray([i * 11 % 240 * 1_000 for i in range(SE_COUNT)], dtype=np.float64)
    zeros = np.zeros(SE_COUNT)
    records = Records(data=pd.DataFrame({
        "RECID": np.arange(1, SE_COUNT + 1), "MARS": np.ones(SE_COUNT, dtype=np.int64),
        "age_head": np.full(SE_COUNT, 40), "XTOT": np.ones(SE_COUNT, dtype=np.int64),
        "e00200": wages, "e00200p": wages, "e00200s": zeros,
        "e00900": profits, "e00900p": profits, "e00900s": zeros,
    }), start_year=YEAR, gfactors=None, weights=None, adjust_ratios=None)

    def payroll():
        # Upstream computes regular payroll and other fields too. Only compare ordinary SE total.
        EI_PayrollTax(policy, records)
        return np.rint(records.setax * 100).sum(dtype=np.int64)

    samples += measure("taxcalc-payroll-kernel", "se", SE_COUNT, payroll)
    return samples


def read_samples(command):
    completed = subprocess.run(command, text=True, capture_output=True, check=True, timeout=120)
    samples = []
    for line in completed.stdout.splitlines():
        target, component, count, elapsed, checksum = line.split("\t")
        samples.append((target, component, int(count), float(elapsed), int(checksum)))
    return samples


def summarize(samples):
    groups = defaultdict(list)
    checksums = defaultdict(set)
    for target, component, count, elapsed, checksum in samples:
        if not math.isfinite(elapsed) or elapsed <= 0:
            raise ValueError("Invalid benchmark duration")
        groups[(component, target)].append((count, elapsed))
        checksums[component].add(checksum)
    if any(len(values) != 1 for values in checksums.values()):
        raise ValueError(f"Inconsistent component checksums: {dict(checksums)}")
    expected_groups = {
        ("rate", "native"), ("rate", "wasm-sdk"), ("rate", "python-numba-scalar"),
        ("rate", "numba-compiled-batch"), ("se", "native"), ("se", "wasm-sdk"),
        ("se", "taxcalc-payroll-kernel"),
    }
    if groups.keys() != expected_groups:
        raise ValueError("Unexpected or missing benchmark targets")
    rows = []
    for (component, target), observations in sorted(groups.items()):
        count = RATE_COUNT if component == "rate" else SE_COUNT
        if len(observations) != TRIALS or any(n != count for n, _ in observations):
            raise ValueError("Unexpected sample count")
        timings = [elapsed for _, elapsed in observations]
        med = median(timings)
        rows.append({"component": component, "target": target, "count": count,
                     "median_ms": round(med, 6), "min_ms": round(min(timings), 6),
                     "max_ms": round(max(timings), 6),
                     "calculations_per_second": round(count / (med / 1000)),
                     "checksum": next(iter(checksums[component]))})
    print("Matching component checksums across all targets.")
    print("| Component | Target | Cases | Median ms | Cases/s |")
    print("| --- | --- | ---: | ---: | ---: |")
    for row in rows:
        print(f"| {row['component']} | {row['target']} | {row['count']:,} | "
              f"{row['median_ms']:.3f} | {row['calculations_per_second']:,} |")
    print("BENCHMARK_RESULTS " + json.dumps(rows, separators=(",", ":")))


def main():
    harness = Path(__file__).resolve().parent
    executable = "benchmark.exe" if sys.platform == "win32" else "benchmark"
    samples = read_samples([str(harness / "target" / "release" / executable)])
    samples += read_samples(["node", str(harness / "benchmark.mjs")])
    samples += reference_samples()
    summarize(samples)


if __name__ == "__main__":
    main()
