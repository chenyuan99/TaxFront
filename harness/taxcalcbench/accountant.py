"""Prepare or explicitly run the single-agent TaxCalcBench TY2025 federal baseline."""

import argparse
import base64
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import hashlib
import json
import math
from pathlib import Path
import subprocess
from xml.etree import ElementTree

from attribution import SUPPORT, attribute, summarize_attribution
from bench_paths import HARNESS, ROOT
from fixtures import CACHE, DOWNLOAD_WORKERS, LOCK, download

REVISION = "fdfe0db992ae9033f5b8b942633181a3596da64c"
MANIFEST_SHA = "6eb0d235a0bdf827c94c573f81a50dca8e3617984e0924fb4482c3f0f372f032"
DIRECTORY = CACHE / "ty25"
FIELDS = json.loads((ROOT / "ty25-us-fields.json").read_text())
CASES = tuple(f"ty25-us-{n:03}" for n in range(1, 11))


def verified(path, digest):
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(f"Checksum mismatch for {path.name}")
    return data


def load_manifest(fetch):
    path = DIRECTORY / "ty25_manifest.json"
    if fetch:
        download(f"https://raw.githubusercontent.com/PolicyEngine/policyengine-taxcalcbench/"
                 f"{LOCK['revision']}/taxcalcbench_pe/ty25_manifest.json", path, MANIFEST_SHA)
    manifest = json.loads(verified(path, MANIFEST_SHA))
    if sorted(k for k in manifest if k.startswith("ty25-us-")) != list(CASES):
        raise ValueError("Unexpected federal roster")
    return manifest


def prepare(case, files, fetch=False):
    if case not in CASES:
        raise ValueError("Expected a TY25 federal case")
    base = DIRECTORY / case
    if fetch:
        url = f"https://raw.githubusercontent.com/column-tax/tax-calc-bench/{REVISION}/tax_calc_bench/ty25/test_data"
        for name, digest in files.items():
            download(f"{url}/{case}/{name}", base / name, digest)
    # Only allow pinned source documents. Never forward the directory, case ID or XML.
    pdfs = [
        {"name": Path(name).name,
         "base64": base64.b64encode(verified(base / name, files[name])).decode("ascii")}
        for name in sorted(files) if name.startswith("input/") and name.endswith(".pdf")
    ]
    name = "input/remaining_data.json"
    data = verified(base / name, files[name]).decode("utf-8")
    return {"remainingDataJson": data, "pdfs": pdfs}


def reference(case, files, *, with_support=False):
    root = ElementTree.fromstring(verified(DIRECTORY / case / "output.xml", files["output.xml"]))
    forms = root.findall("ReturnData/IRS1040")
    if root.tag != "Return" or root.findtext("ReturnHeader/TaxYr") != "2025" or len(forms) != 1:
        raise ValueError("Expected exactly one TY2025 Form 1040")
    fields = FIELDS | SUPPORT if with_support else FIELDS
    return {label: int(forms[0].findtext(tag, "0")) for label, tag in fields.items()}


def parse_amount(values):
    if not values:
        return 0, "missing"
    if len(values) != 1:
        return 0, "duplicate"
    raw = values[0].replace("$", "").replace(",", "").strip()
    if not raw:
        return 0, "blank"
    if raw.startswith("(") and raw.endswith(")"):
        raw = "-" + raw[1:-1]
    try:
        amount = float(raw)
    except ValueError:
        return 0, "invalid"
    return (amount, "numeric") if math.isfinite(amount) else (0, "invalid")


def analyze(text, expected):
    # Preserve Column Tax's zero fallback, but reveal when it earns a match.
    values = defaultdict(list)
    for line in text.splitlines():
        parts = [part.strip() for part in line.split("|")]
        if len(parts) >= 3 and parts[0] in expected:
            values[parts[0]].append(parts[-1])
    parsed = {label: parse_amount(values[label]) for label in expected}
    rows = []
    for label in FIELDS:
        target = expected[label]
        actual, status = parsed[label]
        rows.append({"line": label.split(":")[0], "status": status,
                     "exact": actual == target, "within_5": abs(actual - target) <= 5})
    support = attribute(rows, parsed, expected)
    return {"lines": rows, "support_findings": support}


def grade(text, expected):
    return analyze(text, expected)["lines"]


def summarize(runs):
    rows = [row for run in runs for row in run["lines"]]
    return {
        "returns": len(runs), "targets": len(rows),
        "strict_returns": sum(all(r["exact"] for r in run["lines"]) for run in runs),
        "lenient_returns": sum(all(r["within_5"] for r in run["lines"]) for run in runs),
        "exact": sum(r["exact"] for r in rows),
        "within_5": sum(r["within_5"] for r in rows),
        "attribution": summarize_attribution(runs),
        "format": Counter(r["status"] for r in rows),
        "fallback_matches": sum(r["exact"] and r["status"] != "numeric" for r in rows),
    }


def run(case, payload, live):
    command = ["node", str(HARNESS / "accountant.cjs")]
    if live:
        command.append("--live")
    result = subprocess.run(command, input=json.dumps(payload), text=True,
                            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, check=True, timeout=1860 if live else 360)
    return {"case": case, **json.loads(result.stdout)}


def evaluate_case(case, payload, expected, args):
    if args.replay:
        text = (args.replay / f"{case}.md").read_text(encoding="utf-8")
        if not text.strip():
            raise ValueError(f"Empty saved response for {case}")
        result = {"case": case, "responseSha256": hashlib.sha256(text.encode()).hexdigest()}
    else:
        result = run(case, payload, args.live)
        if not args.live:
            return result
        text = result.pop("text")
    return {**result, **analyze(text, expected)}


def preflight(cases, fetch):
    manifest = load_manifest(fetch)
    with ThreadPoolExecutor(max_workers=DOWNLOAD_WORKERS) as pool:
        inputs = list(pool.map(lambda k: prepare(k, manifest[k], fetch), cases))
    # Preflight the entire selection before a billable request. Keep references
    # on this side of the subprocess boundary.
    expected = {case: reference(case, manifest[case], with_support=True) for case in cases}
    return inputs, expected


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--case", choices=CASES, help="Default is all ten federal cases")
    parser.add_argument("--fetch", action="store_true", help="Download missing verified fixtures")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--replay", type=Path, metavar="DIR",
                      help="Grade DIR/<case>.md locally without calling a provider")
    mode.add_argument("--live", action="store_true", help="Send selected synthetic inputs to Gemini")
    args = parser.parse_args()
    cases = [args.case] if args.case else CASES
    inputs, expected = preflight(cases, args.fetch)
    runs = [evaluate_case(case, payload, expected[case], args)
            for case, payload in zip(cases, inputs, strict=True)]
    if not args.replay:
        print(f"{runs[0]['model']} | {len(runs)} cases | {sum(r['pdfs'] for r in runs)} PDFs")
        if not args.live:
            print("Dry run only. No requests sent or scores generated.")
            return
    summary = summarize(runs)
    report = {"evaluation_only": (ROOT / "prompts/CANARY.txt").read_text(),
              "revision": REVISION, "adapter_revision": LOCK["revision"],
              "mode": "replay" if args.replay else "live", "attribution_version": 1,
              "baseline": "ty25-us", "summary": summary, "runs": runs}
    folder = ROOT / "results"
    folder.mkdir(exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    path = folder / f"accountant-{stamp}.json"
    path.write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(summary), path)


if __name__ == "__main__":
    main()
