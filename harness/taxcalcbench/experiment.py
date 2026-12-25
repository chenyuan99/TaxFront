"""Run the single-pass TY25 federal Accountant control with Inspect AI."""

import argparse
import asyncio
from collections import Counter
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import re
from statistics import median
import subprocess
from tempfile import TemporaryDirectory

import inspect_ai
from inspect_ai.dataset import Sample
from inspect_ai.scorer import Score, mean, scorer
from inspect_ai.solver import solver

import accountant as bench

# Standard paid Gemini API rates in USD per million tokens. No storage or tools.
# https://ai.google.dev/gemini-api/docs/pricing
PRICES = {
    "gemini-3.5-flash-lite": {"date": "2026-12-21", "input": 0.30, "cached": 0.03,
                              "output_including_thinking": 2.50},
    "gemini-4-carbon": {"date": "2026-12-21", "input": 4.00, "cached": 0.20,
                        "output_including_thinking": 20.00},
}


def estimate_usd(run):
    # Google may route an alias to another model. Allow numeric revision suffixes.
    version = re.sub(r"-\d{3}$", "", run.get("servedModel") or "", flags=re.ASCII)
    price = PRICES.get(version)
    if price is None:
        return None
    usage = run["usage"]
    prompt, output = usage["inputTokens"], usage["outputTokens"]
    thoughts = usage["thoughtsTokens"] or 0
    cached = usage["cachedContentTokens"] or 0
    if prompt is None or output is None or min(prompt, output, thoughts, cached) < 0 or cached > prompt:
        return None
    if usage["totalTokens"] != prompt + output + thoughts:
        return None
    cost = ((prompt - cached) * price["input"] + cached * price["cached"]
            + (output + thoughts) * price["output_including_thinking"])
    return round(cost / 1_000_000, 8)


def measures(runs):
    latencies = [run["latencyMs"] for run in runs]
    costs = [run["estimatedUsd"] for run in runs]
    tokens = [run["usage"]["totalTokens"] for run in runs]
    return {
        "servedModels": Counter(r["servedModel"] or "unknown" for r in runs),
        "medianLatencyMs": median(latencies),
        "totalTokens": sum(tokens) if None not in tokens else None,
        "pricedTrials": len(costs) - costs.count(None),
        "estimatedUsd": round(sum(costs), 8) if None not in costs else None,
    }


def generate(case, payload, args):
    if args.replay:
        text = (args.replay / f"{case}.md").read_text(encoding="utf-8")
        if not text.strip():
            raise ValueError(f"Empty saved response for {case}")
        return {"case": case, "text": text}
    return bench.run(case, payload, args.live)


def failure_category(error):
    if isinstance(error, subprocess.TimeoutExpired):
        return "timeout"
    if isinstance(error, subprocess.CalledProcessError):
        return {20: "empty_response", 21: "rate_limit", 22: "provider_error",
                23: "request_rejected"}.get(error.returncode, "runner_error")
    return "generation_error"


def control_task(inputs, expected, args, completed, failures):
    # Only case/repetition identifiers enter Inspect state. Raw responses stay
    # in memory between solver and scorer, never in logs or sample metadata.
    pending = {}
    scored = args.live or args.replay is not None
    samples = [Sample(id=f"{case}/{repeat}", input=case, metadata={"repeat": repeat})
               for repeat in range(1, args.repeats + 1) for case in inputs]

    @solver
    def accountant_control():
        async def solve(state, _generate):
            case = state.input
            try:
                run = await asyncio.to_thread(generate, case, inputs[case], args)
            except Exception as error:
                category = failure_category(error)
                failures[(case, state.metadata["repeat"])] = category
                print(f"{state.sample_id} failed ({category})", flush=True)
                raise RuntimeError(category) from None
            run["repeat"] = state.metadata["repeat"]
            if scored:
                pending[state.sample_id] = run
            else:
                completed.append(run)
            return state
        return solve

    @scorer(metrics=[mean()])
    def strict_return():
        async def score(state, _target):
            run = pending.pop(state.sample_id)
            text = run.pop("text")
            run["responseSha256"] = hashlib.sha256(text.encode()).hexdigest()
            run.update(await asyncio.to_thread(bench.analyze, text, expected[state.input]))
            if args.live:
                run["estimatedUsd"] = estimate_usd(run)
            completed.append(run)
            return Score(value=int(all(row["exact"] for row in run["lines"])))
        return score

    return inspect_ai.Task(name="accountant-control", dataset=samples, solver=accountant_control(),
                           scorer=strict_return() if scored else None)


def write_report(args, completed, cases, failures, success):
    planned = len(cases) * args.repeats
    scored = {(run["case"], run["repeat"]) for run in completed}
    missing = [{"case": case, "repeat": repeat,
                "reason": failures.get((case, repeat), "unscored")}
               for repeat in range(1, args.repeats + 1) for case in cases
               if (case, repeat) not in scored]
    mode = "live" if args.live else "replay"
    summary = bench.summarize(completed)
    report = {
        "evaluation_only": (bench.ROOT / "prompts/CANARY.txt").read_text(),
        "revision": bench.REVISION, "adapter_revision": bench.LOCK["revision"],
        "inspectVersion": inspect_ai.__version__, "attribution_version": 1,
        "baseline": "ty25-us", "mode": mode, "arm": "standalone" if args.live else "external",
        "maxConcurrentCases": args.concurrency,
        "unscoredTrials": missing, "plannedTrials": planned, "complete": success, "repeats": args.repeats,
        "summary": summary, "runs": completed,
    }
    if args.live:
        report["usdPerMillionTokensByModel"] = PRICES
        summary["measurements"] = measures(completed) if completed else None
    folder = bench.ROOT / "results"
    folder.mkdir(exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    path = folder / f"experiment-{mode}-{stamp}.json"
    path.write_text(json.dumps(report, indent=2) + "\n")
    print(f"{mode} | {len(completed)}/{planned} trials | complete={success}", path)
    print(json.dumps(summary))


def execute(args):
    cases = [args.case] if args.case else bench.CASES
    if args.from_case:
        cases = bench.CASES[bench.CASES.index(args.from_case):]
    payloads, expected = bench.preflight(cases, args.fetch)
    completed = []
    failures = {}
    planned = len(cases) * args.repeats
    task = control_task(dict(zip(cases, payloads, strict=True)), expected, args, completed, failures)
    success = False
    try:
        # Genkit owns inference. Disable Inspect's model, retries and sample logs.
        with TemporaryDirectory() as logs:
            result, = inspect_ai.eval(task, model="none/none", max_samples=args.concurrency, display="none",
                                      fail_on_error=not args.live, retry_on_error=0, log_dir=logs,
                                      log_samples=False, log_model_api=False, log_images=False)
        success = result.status == "success" and len(completed) == planned
        if not success:
            raise RuntimeError("Experiment incomplete. Check inputs and provider access.")
    finally:
        if args.live or (completed and args.replay):
            completed.sort(key=lambda r: (r["repeat"], r["case"]))
            write_report(args, completed, cases, failures, success)
    if not args.live and not args.replay:
        print(f"Dry run | {completed[0]['model']} | {planned} requests | {sum(r['pdfs'] for r in completed)} PDFs | no scores")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    selection = parser.add_mutually_exclusive_group()
    selection.add_argument("--from-case", choices=bench.CASES, help="Run this case and every subsequent case")
    selection.add_argument("--case", choices=bench.CASES, help="Default is all ten cases")
    parser.add_argument("--fetch", action="store_true")
    parser.add_argument("--repeats", type=int, choices=(1, 2, 3), default=1)
    parser.add_argument("--concurrency", type=int, choices=(1, 2, 3), default=1,
                        help="Maximum concurrent Genkit requests")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--live", action="store_true", help="Send synthetic inputs to Gemini for each trial")
    mode.add_argument("--replay", type=Path, metavar="DIR", help="Score existing <case>.md files offline")
    args = parser.parse_args()
    if args.replay and args.repeats != 1:
        parser.error("Replaying one answer repeatedly would duplicate observations")
    if args.live and not any(os.getenv(k) for k in ("GEMINI_API_KEY", "GOOGLE_API_KEY", "GOOGLE_GENAI_API_KEY")):
        parser.error("Live evaluation requires a Gemini key")
    execute(args)


if __name__ == "__main__":
    main()
