"""Run the paired experiment with a user's Codex CLI and pinned TY25 fixtures only."""

import argparse
import base64
from datetime import datetime, timezone
from functools import partial
from hashlib import sha256
import http.client
import json
import os
import re
import subprocess
from tempfile import TemporaryDirectory
from time import monotonic

import accountant as bench
import paired

TOOLS = {"base_deduction_2025", "ordinary_tax_2025", "self_employment_2025"}
DISABLE = ("apps", "shell_tool", "unified_exec", "hooks", "memories", "multi_agent",
           "plugins", "image_generation", "view_image", "goals")
LOCAL = "http://127.0.0.1:11434"


def environment(backend, cwd):
    if backend == "ollama":
        return {"PATH": os.environ["PATH"], "HOME": cwd, "CODEX_HOME": cwd,
                "OLLAMA_HOST": LOCAL, "OLLAMA_BASE_URL": LOCAL}
    return {k: os.environ[k] for k in ("HOME", "PATH", "CODEX_HOME", "LANG", "USER", "LOGNAME")
            if k in os.environ}


def command(backend, model, stage):
    args = ["codex", "exec", "--ephemeral", "--ignore-user-config", "--sandbox", "read-only",
            "--skip-git-repo-check", "--json", "-c", "project_doc_max_bytes=0",
            "-c", 'web_search="disabled"']
    for feature in DISABLE:
        args.extend(["--disable", feature])
    if backend == "ollama":
        args.extend(["--oss", "--local-provider", "ollama"])
    elif backend == "chatgpt":
        args.extend(["-c", 'forced_login_method="chatgpt"'])
    else:
        raise ValueError("Unsupported backend")
    if model:
        args.extend(["--model", model])
    if stage == "assisted":
        path = json.dumps(str(bench.HARNESS / "tax-mcp.cjs"), ensure_ascii=False)
        args.extend(["-c", 'mcp_servers.taxfront={command="node",args=[' + path + '],required=true}'])
    return args + ["-"]


def local_api(path, data=None):
    conn = http.client.HTTPConnection("127.0.0.1", 11434, timeout=10)
    try:
        conn.request("GET" if data is None else "POST", path,
                     None if data is None else json.dumps(data), {"Content-Type": "application/json"})
        response = conn.getresponse()
        if response.status != 200:
            raise ValueError("Ollama unavailable")
        return json.load(response)
    finally:
        conn.close()


def check_backend(backend, model):
    if backend == "ollama":
        if not model or "cloud" in model.lower():
            raise ValueError("Specify a local model tag")
        if model not in {m["name"] for m in local_api("/api/tags")["models"]}:
            raise ValueError("Local model missing")
        details = local_api("/api/show", {"model": model})
        if details.get("remote_model") or details.get("remote_host") or not details.get("model_info"):
            raise ValueError("Local inference required")
    else:
        login = subprocess.run(["codex", "login", "status"], env=environment(backend, ""),
                               capture_output=True, text=True, timeout=15, check=True)
        if "Logged in using ChatGPT" not in login.stdout + login.stderr:
            raise ValueError("ChatGPT sign-in required")


def extract(source):
    documents = []
    for pdf in sorted(source["pdfs"], key=lambda p: p["name"]):
        output = subprocess.run(["pdftotext", "-layout", "-", "-"],
                                input=base64.b64decode(pdf["base64"], validate=True),
                                capture_output=True, timeout=30, check=True)
        text = output.stdout.decode("utf-8").strip()
        if not text:
            raise ValueError("Missing PDF text")
        documents.append({"document": pdf["name"], "text": text})
    return {"source": source, "documents": documents}


def render(payload, stage, proposals):
    data = {"source": payload["source"], "stage": stage, **proposals}
    output = subprocess.run(["node", str(bench.HARNESS / "paired.cjs"), "--render-text"],
                            input=json.dumps(data), capture_output=True, text=True, timeout=60, check=True)
    first, *rest = json.loads(output.stdout)
    return "\n\n".join([first, json.dumps(payload["documents"], ensure_ascii=False), *rest])


def telemetry(raw):
    def count(field):
        n = raw.get(field)
        return n if type(n) is int and n >= 0 else None

    incoming, outgoing = count("input_tokens"), count("output_tokens")
    return {"servedModel": None, "finish": "STOP", "usage": {
        "inputTokens": incoming, "outputTokens": outgoing, "thoughtsTokens": count("reasoning_output_tokens"),
        "cachedContentTokens": count("cached_input_tokens"),
        "totalTokens": None if None in (incoming, outgoing) else incoming + outgoing}}


def collect_item(item, stage, messages, calls):
    if item["type"] == "agent_message":
        messages.append(item["text"])
    elif item["type"] == "mcp_tool_call":
        if stage != "assisted" or item["server"] != "taxfront" or item["tool"] not in TOOLS:
            raise ValueError("Unexpected MCP call")
        result = item.get("result") or {}
        ok = item.get("status") == "completed" and not (item.get("error") or result.get("isError"))
        calls.append({"name": item["tool"], "ok": ok})
    elif item["type"] not in ("reasoning", "error"):
        raise ValueError("Unexpected agent action")


def parse_events(raw, stage):
    messages, turns, calls = [], [], []
    for line in raw.splitlines():
        event = json.loads(line)
        kind = event["type"]
        if kind in ("error", "turn.failed"):
            raise ValueError("Codex turn failed")
        if kind == "turn.completed":
            turns.append(telemetry(event.get("usage") or {}))
        if kind != "item.completed":
            continue
        item = event["item"]
        collect_item(item, stage, messages, calls)
    if len(turns) != 1 or not messages or not messages[-1].strip():
        raise ValueError("No complete answer")
    return {"text": messages[-1], "turns": turns, "calls": calls}


def invoke(payload, stage, _live, *, backend, model, **proposals):
    try:
        prompt = render(payload, stage, proposals)
        args = command(backend, model, stage)
        with TemporaryDirectory() as cwd:
            start = monotonic()
            process = subprocess.run(args, cwd=cwd, env=environment(backend, cwd), input=prompt,
                                     capture_output=True, text=True, timeout=1800, check=True)
            elapsed = round((monotonic() - start) * 1000)
        return {**parse_events(process.stdout, stage), "latencyMs": elapsed,
                "promptSha256": sha256(prompt.encode()).hexdigest()}
    except (OSError, subprocess.SubprocessError, ValueError, KeyError, TypeError, AttributeError) as exc:
        return {"failure": paired.failure_category(exc), "turns": [], "calls": []}


def evaluate(inputs, expected, args, version):
    mode = "codex-" + args.backend
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    path = bench.ROOT / "results" / f"paired-{mode}-{stamp}.json"
    path.parent.mkdir(exist_ok=True)
    metadata = {"calculatorProtocol": paired.calculator_protocol(args.optional_tools),
                "mode": mode, "requestedModel": args.model, "cliVersion": version,
                "inputFormat": "pdftotext-layout", "usdPerMillionTokensByModel": {},
                "evaluation_only": (bench.ROOT / "prompts/CANARY.txt").read_text()}

    def checkpoint(completed):
        paired.save(path, {**metadata, "complete": False, "trials": list(completed.values())})

    stage = partial(invoke, backend=args.backend, model=args.model)
    report = paired.run(inputs, expected, True, args.repeats, checkpoint, stage, optional_tools=args.optional_tools)
    report.update(metadata)
    for name in ("codex_local.py", "tax-mcp.cjs"):
        report["harnessSha256"][name] = sha256((bench.HARNESS / name).read_bytes()).hexdigest()
    paired.save(path, report)
    print(mode, path)
    if not report["complete"]:
        raise SystemExit("Incomplete run. Inspect the redacted diagnostics.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--backend", choices=("ollama", "chatgpt"), required=True)
    parser.add_argument("--model", help="Exact installed Ollama tag or optional Codex model")
    protocols = parser.add_mutually_exclusive_group()
    protocols.add_argument("--manager-study", action="store_true",
                           help="Compare two Manager policies and both proposal orders in six sessions")
    protocols.add_argument("--optional-tools", action="store_true", help="Replay the access-only D protocol")
    parser.add_argument("--run", action="store_true", help="Generate answers. ChatGPT sends data to OpenAI.")
    parser.add_argument("--fetch", action="store_true", help="Download pinned public fixtures")
    parser.add_argument("--repeats", type=int, choices=(1, 2, 3), default=1)
    selection = parser.add_mutually_exclusive_group(required=True)
    selection.add_argument("--case", choices=bench.CASES)
    selection.add_argument("--all", action="store_true")
    args = parser.parse_args()
    if args.model and not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,99}", args.model):
        parser.error("Invalid model name")
    cases = [args.case] if args.case else bench.CASES
    payloads, expected = bench.preflight(cases, args.fetch)
    inputs = {case: extract(source) for case, source in zip(cases, payloads, strict=True)}
    for payload in inputs.values():
        render(payload, "draft", {})
    if not args.run:
        print(f"Verified {len(inputs)} synthetic cases and extracted text. No model requests.")
        return
    try:
        check_backend(args.backend, args.model)
        version = subprocess.check_output(["codex", "--version"], text=True, timeout=10).strip()
    except (OSError, subprocess.SubprocessError, ValueError, KeyError, http.client.HTTPException):
        parser.error("Check Codex installation, ChatGPT sign-in or exact installed local Ollama tag.")
    if args.manager_study:
        from manager_study import evaluate_managers
        evaluate_managers(inputs, expected, args, version, partial(invoke, backend=args.backend, model=args.model))
    else:
        evaluate(inputs, expected, args, version)


if __name__ == "__main__":
    main()
