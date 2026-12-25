"""Paired review experiment. Without --live, run a synthetic offline demo."""

import argparse
import asyncio
from collections import Counter
from datetime import datetime, timezone
from hashlib import sha256
import json
import os
from statistics import mean as average, median
import subprocess
from tempfile import TemporaryDirectory

import inspect_ai
from inspect_ai.dataset import Sample
from inspect_ai.scorer import Score, mean, scorer
from inspect_ai.solver import solver

import accountant as bench
from verification import verify
from experiment import PRICES, estimate_usd, failure_category

REVIEWS = {"B": "self", "C": "independent", "D": "assisted"}
ARMS = {"A": "standalone", **REVIEWS}
COMPARISONS = ("AB", "AC", "BC", "CD")
KEYS = ("GEMINI_API_KEY", "GOOGLE_API_KEY", "GOOGLE_GENAI_API_KEY")


def invoke(source, stage, live, **proposals):
    # Each subprocess has exactly its own input, fresh Genkit state and no XML.
    data = {"source": source, "stage": stage, **proposals}
    mode = "--live" if live else "--demo"
    env = os.environ.copy()
    if not live:
        for key in KEYS:
            env.pop(key, None)
    try:
        result = subprocess.run(["node", str(bench.HARNESS / "paired.cjs"), mode],
                                input=json.dumps(data), text=True, stdout=subprocess.PIPE,
                                stderr=subprocess.DEVNULL, env=env, check=True,
                                timeout=1860 if live else 60)
        return json.loads(result.stdout)
    except (subprocess.SubprocessError, json.JSONDecodeError) as error:
        return {"failure": failure_category(error), "turns": [], "calls": []}


def reconcile(request, arm, draft, review, source, stage, optional_tools):
    proposals = {"draft": draft, "review": review}
    if arm == "D" and not optional_tools:
        evidence = verify(source, review, stage)
        if evidence is None:
            return None
        proposals["verification"] = evidence
    return request(arm + "-manager", "manager", **proposals)


def generate_trial(source, live, order, invoke_stage=None, *, optional_tools=False):
    stage_call = invoke_stage or invoke
    stages, answers = {}, {}

    def request(slot, stage, **proposals):
        result = stage_call(source, stage, live, **proposals)
        text = result.pop("text", None)
        stages[slot] = result
        if not text or not text.strip():
            result.setdefault("failure", "empty_response")
            return None
        result["responseSha256"] = sha256(text.encode()).hexdigest()
        return text

    draft = request("draft", "draft")
    if not draft:
        return stages, answers
    answers["A"] = draft
    for arm in order:
        # Never supply a draft, another review or scores to C or D.
        context = {"draft": draft} if arm == "B" else {}
        review = request(arm, REVIEWS[arm], **context)
        if not review:
            continue
        answers[arm + "-review"] = review
        final = reconcile(request, arm, draft, review, source, stages[arm], optional_tools)
        if final:
            answers[arm] = final
    return stages, answers


def score_trial(case, repeat, stages, answers, expected):
    # Called only after every proposed answer is frozen. No amounts or
    # proposals are returned by the scorer.
    scores, reviews = {}, {}
    for arm, answer in answers.items():
        scored = bench.analyze(answer, expected)
        scored["strict"] = all(row["exact"] for row in scored["lines"])
        if arm.endswith("-review"):
            reviews[arm.removesuffix("-review")] = scored
        else:
            scores[arm] = scored
    return {"case": case, "repeat": repeat, "stages": stages, "scores": scores, "reviews": reviews,
            "unavailable": [arm for arm in ARMS if arm not in scores]}


def comparison(trials, pair, sources=("scores", "scores")):
    before, after = pair
    changes = Counter()
    case_deltas = {}
    for trial in trials:
        left = trial[sources[0]].get(before)
        right = trial[sources[1]].get(after)
        a = int(bool(left and left["strict"]))
        b = int(bool(right and right["strict"]))
        case_deltas.setdefault(trial["case"], []).append(b - a)
        if left is None or right is None:
            continue
        changes["pairs"] += 1
        changes["fixedReturns"] += int(not left["strict"] and right["strict"])
        changes["brokenReturns"] += int(left["strict"] and not right["strict"])
        for a, b in zip(left["lines"], right["lines"], strict=True):
            changes["fixedLines"] += int(not a["exact"] and b["exact"])
            changes["brokenLines"] += int(a["exact"] and not b["exact"])
    deltas = {case: average(values) for case, values in case_deltas.items()}
    return {"strictDeltaPerPlanned": average(deltas.values()), "caseDeltas": deltas,
            **{key: changes[key] for key in
               ("pairs", "fixedReturns", "brokenReturns", "fixedLines", "brokenLines")}}


def arm_stages(trial, arm):
    names = ["draft"] if arm == "A" else ["draft", arm, arm + "-manager"]
    return [trial["stages"][name] for name in names if name in trial["stages"]]


def usage(stages, live):
    turns = [turn for stage in stages for turn in stage["turns"]]
    prices = [estimate_usd(t) for t in turns] if live else []
    tokens = [turn["usage"]["totalTokens"] for turn in turns]
    failures = Counter(s["failure"] for s in stages if "failure" in s)
    complete = bool(turns) and not failures and all(s["turns"] for s in stages)
    return {
        "stages": len(stages), "observedModelTurns": len(turns),
        "servedModels": Counter(t["servedModel"] or "unknown" for t in turns),
        "toolCalls": Counter(c["name"] for s in stages for c in s["calls"]),
        "toolErrors": sum(not c["ok"] for s in stages for c in s["calls"]),
        "failures": failures,
        "totalTokens": sum(tokens) if complete and None not in tokens else None,
        "estimatedUsd": round(sum(prices), 8) if live and complete and None not in prices else None,
        "knownUsd": round(sum(p for p in prices if p is not None), 8)
        if any(p is not None for p in prices) else None,
    }


def arm_summary(trials, arm, live):
    scored = [trial for trial in trials if arm in trial["scores"]]
    summary = bench.summarize([trial["scores"][arm] for trial in scored])
    costs = usage([s for t in trials for s in arm_stages(t, arm)], live)
    correct = summary["strict_returns"]
    elapsed = [sum(stage["latencyMs"] for stage in arm_stages(t, arm)) for t in scored]
    summary.update({
        "planned": len(trials), "strictPerPlanned": correct / len(trials),
        "medianGenerationMs": median(elapsed) if live and elapsed else None,
        "usdPerCorrectReturn": costs["estimatedUsd"] / correct
        if correct and costs["estimatedUsd"] is not None else None,
        "usage": costs,
    })
    return summary


def calculator_protocol(optional_tools):
    return "optional-v1" if optional_tools else "required-v2"


def verification_summary(trials):
    checks = [t["stages"]["D"]["verification"] for t in trials
              if "verification" in t["stages"].get("D", {})]
    completed = [c for c in checks if c["status"] == "completed"]
    return {"attempted": len(checks), "completed": len(completed),
            "outcomes": Counter(c["status"] for c in checks),
            "baseDifferences": sum(not c["baseMatches"] for c in completed),
            "ordinaryDifferences": sum(not c["ordinaryMatches"] for c in completed),
            "latencyMs": sum(c["latencyMs"] for c in checks)}


def make_report(trials, live, repeats, *, optional_tools=False):
    return {
        "evaluation_only": (bench.ROOT / "prompts/CANARY.txt").read_text(),
        "mode": "live" if live else "scripted-demo", "inspectVersion": inspect_ai.__version__,
        "harnessSha256": {name: sha256((bench.HARNESS / name).read_bytes()).hexdigest()
                          for name in ("paired.py", "paired.cjs", "accountant.py", "attribution.py", "verification.py")},
        "revision": bench.REVISION, "adapter_revision": bench.LOCK["revision"],
        "attribution_version": 1, "repeats": repeats, "arms": ARMS,
        "calculatorProtocol": calculator_protocol(optional_tools),
        "verification": verification_summary(trials),
        "uniqueCases": len({t["case"] for t in trials}),
        "complete": all(not t["unavailable"] for t in trials),
        "usdPerMillionTokensByModel": PRICES if live else {},
        "experimentUsage": usage([s for t in trials for s in t["stages"].values()], live),
        "byArm": {a: arm_summary(trials, a, live) for a in ARMS},
        "paired": {pair: comparison(trials, pair) for pair in COMPARISONS},
        "reviewEffects": {arm: {
            "draftToReview": comparison(trials, ("A", arm), ("scores", "reviews")),
            "reviewToManager": comparison(trials, (arm, arm), ("reviews", "scores")),
        } for arm in REVIEWS},
        "trials": trials,
    }


def paired_task(inputs, expected, live, repeats, completed, checkpoint, invoke_stage, optional_tools):
    pending = {}
    samples = [Sample(id=f"{case}/{r}", input=case, metadata={"repeat": r})
               for r in range(1, repeats + 1) for case in inputs]

    @solver
    def solve_case():
        async def solve(state, _generate):
            # Rotate the order so the same reviewer does not always run first.
            offset = (list(inputs).index(state.input) + state.metadata["repeat"] - 1) % len(REVIEWS)
            order = list(REVIEWS)
            pending[state.sample_id] = await asyncio.to_thread(
                generate_trial, inputs[state.input], live, order[offset:] + order[:offset], invoke_stage,
                optional_tools=optional_tools)
            return state
        return solve

    @scorer(metrics={arm: [mean()] for arm in ARMS})
    def grade_case():
        async def score(state, _target):
            stages, answers = pending.pop(state.sample_id)
            trial = await asyncio.to_thread(
                score_trial, state.input, state.metadata["repeat"], stages, answers, expected[state.input])
            completed[state.sample_id] = trial
            if checkpoint:
                checkpoint(completed)
                print(f"{state.sample_id} frozen, {len(trial["scores"])}/4 answers", flush=True)
            return Score(value={arm: int(trial["scores"].get(arm, {}).get("strict", False)) for arm in ARMS})
        return score

    return inspect_ai.Task(name="paired-ty25", dataset=samples, solver=solve_case(), scorer=grade_case())


def run(inputs, expected, live, repeats, checkpoint=None, invoke_stage=None, *, optional_tools=False):
    completed = {}
    task = paired_task(inputs, expected, live, repeats, completed, checkpoint, invoke_stage, optional_tools)
    with TemporaryDirectory() as logs:
        result, = inspect_ai.eval(task, model="none/none", display="none", max_samples=1,
                                  log_dir=logs, log_samples=False, log_model_api=False,
                                  log_images=False, retry_on_error=0, fail_on_error=False)
    trials = []
    for r in range(1, repeats + 1):
        for case in inputs:
            trial = completed.get(f"{case}/{r}")
            if trial is None:
                trial = score_trial(case, r, {"draft": {"failure": "unscored", "turns": [], "calls": []}},
                                    {}, expected[case])
            trials.append(trial)
    report = make_report(trials, live, repeats, optional_tools=optional_tools)
    report["complete"] &= result.status == "success"
    return report


def save(path, data):
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(data, indent=2) + "\n")
    temporary.replace(path)


def parse_args():
    parser = argparse.ArgumentParser(description=__doc__)
    selection = parser.add_mutually_exclusive_group()
    selection.add_argument("--case", choices=bench.CASES)
    selection.add_argument("--all", action="store_true", help="Select all ten federal cases")
    parser.add_argument("--fetch", action="store_true", help="Fetch missing pinned fixtures")
    parser.add_argument("--optional-tools", action="store_true", help="Replay the access-only D protocol")
    parser.add_argument("--live", action="store_true", help="Billable, up to nine model turns per trial")
    parser.add_argument("--repeats", type=int, choices=(1, 2, 3), default=1)
    args = parser.parse_args()
    if args.live and not (args.case or args.all):
        parser.error("Choose --case or --all explicitly for live runs")
    if args.live and not any(os.getenv(key) for key in KEYS):
        parser.error("Live evaluation requires a Gemini key")
    return args


def main():
    args = parse_args()
    if args.case or args.all:
        cases = [args.case] if args.case else bench.CASES
        payloads, expected = bench.preflight(cases, args.fetch)
        inputs = dict(zip(cases, payloads, strict=True))
        if not args.live:
            for case, payload in inputs.items():
                bench.run(case, payload, False)
            print(f"Verified {len(inputs)} inputs. No generations or scores.")
            return
    else:
        demo = {"input": {"return_data": {"irs1040": {"filing_status": {"value": "single"}}}}}
        inputs = {"demo": {"remainingDataJson": json.dumps(demo), "pdfs": [{"name": "demo.pdf", "base64": "QQ=="}]}}
        expected = {"demo": dict.fromkeys(bench.FIELDS | bench.SUPPORT, 0)}
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    mode = "live" if args.live else "scripted-demo"
    path = bench.ROOT / "results" / f"paired-{mode}-{stamp}.json"
    path.parent.mkdir(exist_ok=True)

    def checkpoint(completed):
        save(path, {"evaluation_only": (bench.ROOT / "prompts/CANARY.txt").read_text(),
                    "calculatorProtocol": calculator_protocol(args.optional_tools),
                    "mode": mode, "complete": False, "revision": bench.REVISION,
                    "planned": len(inputs) * args.repeats, "trials": list(completed.values())})

    report = run(inputs, expected, args.live, args.repeats, checkpoint if args.live else None,
                 optional_tools=args.optional_tools)
    save(path, report)
    print(report["mode"], path)
    for arm, stats in report["byArm"].items():
        print(arm, ARMS[arm], f"{stats['strict_returns']}/{stats['planned']} strict, {stats['returns']} scored")
    print(json.dumps(report["paired"]))
    if not report["complete"]:
        raise SystemExit("Incomplete paired evaluation. See redacted stage diagnostics.")


if __name__ == "__main__":
    main()
