"""Paired prompt and presentation-order comparison for TY25 Codex reconciliation."""

from datetime import datetime, timezone
from hashlib import sha256

import accountant as bench
import paired

PROPOSALS = ("draft", "independent")
# Each cell gets its own ephemeral session. The order inside each prompt is
# independent of the order in which the four sessions run.
CELLS = {
    "controlDraftFirst": (False, PROPOSALS),
    "evidenceDraftFirst": (True, PROPOSALS),
    "controlReviewFirst": (False, PROPOSALS[::-1]),
    "evidenceReviewFirst": (True, PROPOSALS[::-1]),
}
SLOTS = (*PROPOSALS, *CELLS)
CONTRASTS = {
    "policyDraftFirst": ("controlDraftFirst", "evidenceDraftFirst"),
    "policyReviewFirst": ("controlReviewFirst", "evidenceReviewFirst"),
    "orderControl": ("controlDraftFirst", "controlReviewFirst"),
    "orderEvidence": ("evidenceDraftFirst", "evidenceReviewFirst"),
}


def generate(source, offset, invoke):
    stages, answers = {}, {}

    def request(slot, role, **options):
        result = invoke(source, role, True, **options)
        text = result.pop("text", None)
        stages[slot] = result
        if "failure" in result or not text or not text.strip():
            result.setdefault("failure", "empty_response")
            return
        result["responseSha256"] = sha256(text.encode()).hexdigest()
        answers[slot] = text

    for slot in PROPOSALS:
        request(slot, slot)
    if len(answers) == 2:
        names = list(CELLS)
        offset %= len(names)
        for slot in names[offset:] + names[:offset]:
            evidence, (first, second) = CELLS[slot]
            request(slot, "manager", draft=answers[first], review=answers[second], evidenceFirst=evidence)
    return stages, answers


def decision(scores, slot):
    draft, review, final = (scores[k]["strict"] for k in (*PROPOSALS, slot))
    return {"draftExact": draft, "reviewExact": review, "finalExact": final,
            "lostExact": (draft or review) and not final,
            "recovered": not (draft or review) and final}


def trial(case, repeat, source, expected, invoke):
    offset = bench.CASES.index(case) + repeat - 1
    stages, answers = generate(source, offset, invoke)
    # Reference data first enters scoring after all available outputs are frozen.
    scores = {}
    for name, text in answers.items():
        result = bench.analyze(text, expected)
        result["strict"] = all(row["exact"] for row in result["lines"])
        scores[name] = result
    return {"case": case, "repeat": repeat, "stages": stages, "scores": scores,
            "unavailable": [k for k in SLOTS if k not in scores],
            "decisions": {k: decision(scores, k) for k in CELLS if k in scores}}


def contrast(trials, pair):
    # Failures change coverage only. Never count them as flips or wins.
    matched = [t for t in trials if all(k in t["scores"] for k in pair)]
    if not matched:
        return {"pairs": 0}
    result = paired.comparison(matched, pair)
    result["strictDeltaPerMatchedCase"] = result.pop("strictDeltaPerPlanned")
    return result


def outcomes(trials, slot):
    rows = [t["decisions"][slot] for t in trials if slot in t["decisions"]]
    available = sum(d["draftExact"] or d["reviewExact"] for d in rows)
    return {"scored": len(rows), "availableExact": available,
            "lostExact": sum(d["lostExact"] for d in rows),
            "neitherExact": len(rows) - available, "recovered": sum(d["recovered"] for d in rows)}


def summarize(trials):
    return {
        "bySlot": {k: bench.summarize([t["scores"][k] for t in trials if k in t["scores"]]) for k in SLOTS},
        "decisions": {k: outcomes(trials, k) for k in CELLS},
        "contrasts": {k: contrast(trials, pair) for k, pair in CONTRASTS.items()},
        "experimentUsage": paired.usage([s for t in trials for s in t["stages"].values()], True),
    }


def evaluate_managers(inputs, expected, args, version, invoke):
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    path = bench.ROOT / "results" / f"manager-{args.backend}-{stamp}.json"
    path.parent.mkdir(exist_ok=True)
    code = ("manager_study.py", "codex_local.py", "paired.py", "paired.cjs", "accountant.py", "attribution.py")
    data = ("ty25-us-fields.json", "prompts/benchmark/ty25-us.txt")
    trials = []
    report = {
        "evaluation_only": (bench.ROOT / "prompts/CANARY.txt").read_text(),
        "protocol": "manager-order-v1", "mode": "codex-" + args.backend,
        "requestedModel": args.model, "cliVersion": version, "inputFormat": "pdftotext-layout",
        "revision": bench.REVISION, "adapter_revision": bench.LOCK["revision"],
        "harnessSha256": {f: sha256((base / f).read_bytes()).hexdigest()
                          for base, files in ((bench.HARNESS, code), (bench.ROOT, data)) for f in files},
        "selected": list(inputs), "repeats": args.repeats, "planned": len(inputs) * args.repeats,
        "trials": trials, "complete": False,
    }
    for repeat in range(1, args.repeats + 1):
        for case, source in inputs.items():
            row = trial(case, repeat, source, expected[case], invoke)
            trials.append(row)
            paired.save(path, report)
            print(f"{case}/{repeat} frozen, {len(row['scores'])}/6 answers", flush=True)
    report.update(summarize(trials))
    report["complete"] = all(not t["unavailable"] for t in trials)
    paired.save(path, report)
    print(report["mode"], path)
    if not report["complete"]:
        raise SystemExit("Incomplete Manager study. Inspect the redacted diagnostics.")
