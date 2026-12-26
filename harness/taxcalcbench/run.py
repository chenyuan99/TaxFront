"""Run the verified corpus offline and compare TaxFront against explicit 1040 amounts."""

import argparse
import hashlib
import json
import subprocess
from collections import Counter

from adapter import ENGINE_LINES, corpus, lines, prepare, scoring
from bench_paths import HARNESS, ROOT
from fixtures import CORPUS, LOCK

BASELINE = ROOT / "baseline.json"
RESULTS = ROOT / "results"


def calculate(inputs):
    process = subprocess.run(
        ["node", str(HARNESS / "engine.mjs")], input=json.dumps(inputs),
        check=True, text=True, stdout=subprocess.PIPE, timeout=60,
    )
    payload = json.loads(process.stdout)
    if len(payload["results"]) != len(inputs):
        raise ValueError("Incomplete TaxFront response")
    for result in payload["results"]:
        if result.keys() != set(ENGINE_LINES):
            raise ValueError("Unexpected TaxFront line set")
    return payload["engine"], payload["results"]


def evaluate(cases):
    prepared = [prepare(json.loads(case.input_json)) for case in cases]
    engine, estimates = calculate([item[0] for item in prepared])
    rows = []
    for case, (inputs, blocked, limits), estimate in zip(cases, prepared, estimates, strict=True):
        expected = lines.read_expected(case.output_xml)
        for line in lines.LINES:
            number = line.number
            reasons = limits[number]
            if known := lines.key_limitation(case.name, number):
                reasons.append(known)
            if number == "1a":
                amount = inputs["wagesCents"]  # Mapping diagnostic, excluded from engine counts.
            elif number in ENGINE_LINES:
                amount = int(estimate[number])
            else:
                amount = None
                blocked[number] = "Outside the scoped federal estimate"
            reason = blocked.get(number)
            row = scoring.compare_amount(
                expected.get(number), None if amount is None or reason else amount / 100,
                unsupported=reason, limitations=tuple(sorted(set(reasons))),
            )
            rows.append(dict(case=case.name, line=number, label=line.label, **row))
    return engine, rows


def counts(rows):
    statuses = Counter(row["status"] for row in rows)
    return {
        "scored": statuses["exact"] + statuses["different"],
        "explicit": sum(row["reference"] is not None for row in rows),
        **dict(sorted(statuses.items())),
    }


def summarize(engine, rows):
    # Include the other unsupported targets in coverage. Never credit an input echo.
    targets = [r for r in rows if r["line"] != "1a"]
    scored = [r for r in targets if r["status"] in ("exact", "different")]
    summary = scoring.return_summary(targets)
    summary["with_score"] = len({r["case"] for r in scored})
    summary["unscored_lines_distribution"] = {
        str(k): v for k, v in summary["unscored_lines_distribution"].items()
    }
    return {
        "evaluation_notice": corpus.EVALUATION_NOTICE,
        "canaries": corpus.EVALUATION_CANARIES,
        "tax_year": 2024,
        "taxcalcbench_revision": corpus.REVISION,
        "policyengine_adapter_revision": LOCK["revision"],
        "taxfront_core": engine,
        "returns_excluding_1a": summary,
        "targets_excluding_1a": counts(targets),
        "wage_mapping_only_1a": counts([r for r in rows if r["line"] == "1a"]),
        "by_line": {
            line.number: counts([r for r in targets if r["line"] == line.number])
            for line in lines.LINES if line.number != "1a"
        },
        # Detect offsets between cases even if aggregate counts do not move.
        "rows_sha256": hashlib.sha256(json.dumps(rows, sort_keys=True).encode()).hexdigest(),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Fail on a change from baseline.json")
    args = parser.parse_args()
    engine, rows = evaluate(corpus.verified_cases(CORPUS))
    report = summarize(engine, rows)
    formatted = json.dumps(report, indent=2) + "\n"
    RESULTS.mkdir(exist_ok=True)
    (RESULTS / "summary.json").write_text(formatted)
    (RESULTS / "details.json").write_text(json.dumps(dict(report, rows=rows), indent=2) + "\n")
    print(f"TaxFront Core {engine['version']} | TY2024 | {len(rows)} targets")
    print("Engine comparisons", report["targets_excluding_1a"])
    print("Returns", report["returns_excluding_1a"])
    print("Wage mapping only", report["wage_mapping_only_1a"])
    if args.check and formatted != BASELINE.read_text():
        raise SystemExit("Baseline changed. Inspect results/summary.json and results/details.json.")


if __name__ == "__main__":
    main()
