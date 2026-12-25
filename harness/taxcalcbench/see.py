"""Accountant knowledge evaluation using the public IRS SEE samples."""

import argparse
from collections import Counter
from datetime import datetime, timezone
import hashlib
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import re
import subprocess
from urllib.request import urlopen

from bench_paths import HARNESS, ROOT

CACHE = ROOT / ".cache/see"
SOURCE = "https://www.irs.gov/tax-professionals/enrolled-agents/see-sample-test-questions-part-"
PARTS = {1: "Individuals", 2: "Businesses", 3: "Representation, Practices, and Procedures"}
PINS = {
    1: "b42b74932aac03413204f1b22100438893a849d09037a06ba120385c46ab667f",
    2: "b3c8aa1984a7d18d0ab8e688863a86a13e5030083261a905e6b45e47caa48126",
    3: "4e25c2faaf341cb83bd3ab2b763c476c93aed66d0970a85d42533bfc505f16ae",
}
INSTRUCTION = ("You are the TaxFront Accountant taking a practice examination. "
               "Use US federal tax law through December 31, 2025. "
               "Return only one letter A, B, C or D.")


class Paragraphs(HTMLParser):
    """Retain paragraph and line boundaries while dropping inline markup."""

    def __init__(self):
        super().__init__()
        self.lines = []
        self.current = None

    def handle_starttag(self, tag, attrs):
        if tag == "p":
            self.current = []
        elif tag == "br" and self.current is not None:
            self.current.append("\n")

    def handle_data(self, data):
        if self.current is not None:
            self.current.append(data)

    def handle_endtag(self, tag):
        if tag == "p" and self.current is not None:
            for line in "".join(self.current).splitlines():
                if line.strip():
                    self.lines.append(" ".join(line.split()))
            self.current = None


def parse(html):
    parser = Paragraphs()
    parser.feed(html)
    parser.close()
    items = []
    lines = []
    for line in parser.lines:
        if line.startswith(f"{len(items) + 1}."):
            lines = [line]
        elif lines and line.startswith("Key:"):
            key = line.removeprefix("Key:").strip()
            # Part 2, question 17 omits the period after option C.
            options = [row[0] for row in lines if re.match(r"^[A-D]\.? ", row)]
            if options != list("ABCD") or key not in options:
                raise ValueError("Malformed SEE question or key")
            items.append(("\n".join(lines), key))
            lines = []
        elif lines:
            lines.append(line)
    return items


def digest(items):
    return hashlib.sha256(json.dumps(items, separators=(",", ":")).encode()).hexdigest()


def load_part(part, fetch):
    path = CACHE / f"part-{part}.html"
    if fetch:
        with urlopen(SOURCE + str(part), timeout=30) as response:
            raw = response.read()
    else:
        raw = path.read_bytes()
    items = parse(raw.decode("utf-8"))
    if len(items) != 20 or digest(items) != PINS[part]:
        raise ValueError(f"IRS SEE part {part} changed. Review the source before updating the pin.")
    if fetch:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(raw)
    return items


def prepare(parts, fetch=False, question=None):
    prompts, keys = {}, {}
    for part in parts:
        for n, (body, key) in enumerate(load_part(part, fetch), 1):
            if question is None or n == question:
                identifier = f"see-{part}-{n:02}"
                prompts[identifier] = f"{INSTRUCTION}\n\n{PARTS[part]}\n{body}"
                keys[identifier] = key
    return prompts, keys


def generate(prompt):
    result = subprocess.run(["node", str(HARNESS / "see.cjs"), "--live"], input=prompt,
                            text=True, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                            timeout=360, check=True)
    return json.loads(result.stdout)


def classify(answer, key):
    if answer is None:
        return "missing"
    if not isinstance(answer, str) or answer.strip() not in ("A", "B", "C", "D"):
        return "invalid"
    return "correct" if answer.strip() == key else "incorrect"


def summary(outcomes):
    counts = Counter(outcomes)
    return {"questions": len(outcomes), "accuracy": counts["correct"] / len(outcomes),
            **{k: counts[k] for k in ("correct", "incorrect", "invalid", "missing")}}


def evaluate(prompts, keys, replay=None):
    if replay is not None and (not isinstance(replay, dict) or replay.keys() - keys.keys()):
        raise ValueError("Expected a JSON object keyed by selected SEE question IDs")
    rows = []
    for identifier, prompt in prompts.items():
        row = {"id": identifier, "promptSha256": hashlib.sha256(prompt.encode()).hexdigest()}
        if replay is not None:
            answer = replay.get(identifier)
        else:
            try:
                result = generate(prompt)
                answer = result.pop("text")
                for field in ("model", "servedModel", "latencyMs", "usage"):
                    row[field] = result[field]
            except (subprocess.SubprocessError, json.JSONDecodeError):
                answer = None
        row["outcome"] = classify(answer, keys[identifier])
        rows.append(row)
    parts = sorted({int(row["id"].split("-")[1]) for row in rows})
    return {
        "evaluation": "IRS SEE sample questions", "lawThrough": "2025-12-31",
        "mode": "live" if replay is None else "replay",
        "overall": summary([r["outcome"] for r in rows]),
        "parts": {PARTS[p]: {"source": SOURCE + str(p), "sha256": PINS[p],
                             **summary([r["outcome"] for r in rows if r["id"].startswith(f"see-{p}-")])}
                  for p in parts},
        "results": rows,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fetch", action="store_true", help="Refresh selected IRS pages")
    parser.add_argument("--part", type=int, choices=PARTS)
    parser.add_argument("--question", type=int, choices=range(1, 21), help="Requires --part")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--live", action="store_true", help="Billable, one request per selected question")
    mode.add_argument("--replay", type=Path, help="JSON file of ID to single-letter answers")
    args = parser.parse_args()
    if args.question and not args.part:
        parser.error("--question requires --part")
    if args.live and not any(os.getenv(k) for k in ("GEMINI_API_KEY", "GOOGLE_API_KEY", "GOOGLE_GENAI_API_KEY")):
        parser.error("Live evaluation requires a Gemini key")
    prompts, keys = prepare([args.part] if args.part else PARTS, args.fetch, args.question)
    if not args.live and not args.replay:
        print(f"Prepared {len(prompts)} SEE questions. No inference or scoring.")
        return
    replay = None
    if args.replay:
        replay = json.loads(args.replay.read_text(encoding="utf-8"))
        if not isinstance(replay, dict):
            parser.error("Expected a JSON object of SEE answers")
    report = evaluate(prompts, keys, replay)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    path = ROOT / "results" / f"see-{report['mode']}-{stamp}.json"
    path.parent.mkdir(exist_ok=True)
    path.write_text(json.dumps(report, indent=2) + "\n")
    print(path, report["overall"])
    if report["overall"]["missing"]:
        raise SystemExit("Incomplete SEE evaluation")


if __name__ == "__main__":
    main()
