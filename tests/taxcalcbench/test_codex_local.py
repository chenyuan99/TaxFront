from importlib.util import find_spec
import json
import os
from types import SimpleNamespace
import unittest
from unittest.mock import patch

if find_spec("inspect_ai"):
    import codex_local as runner


def events(*items):
    entries = [{"type": "item.completed", "item": item} for item in items]
    entries.append({"type": "turn.completed", "usage": {"input_tokens": 20, "output_tokens": 8,
                                                        "reasoning_output_tokens": 4}})
    return "\n".join(map(json.dumps, entries))


@unittest.skipUnless(find_spec("inspect_ai"), "Install the Inspect requirements first")
class CodexTest(unittest.TestCase):
    def test_ephemeral_and_assisted_only(self):
        for stage in ("draft", "self", "independent", "assisted", "manager"):
            args = runner.command("chatgpt", None, stage)
            self.assertTrue({"--ephemeral", "--ignore-user-config", "read-only", "shell_tool",
                             'web_search="disabled"', 'forced_login_method="chatgpt"'}.issubset(args))
            self.assertEqual("tax-mcp.cjs" in " ".join(args), stage == "assisted")
            self.assertEqual(args[-1], "-")
        self.assertIn("--oss", runner.command("ollama", "example:local", "draft"))

    def test_no_api_key_or_inherited_provider_url(self):
        keys = {"OPENAI_API_KEY", "GEMINI_API_KEY", "OPENAI_BASE_URL", "CODEX_API_KEY", "NODE_OPTIONS"}
        with patch.dict(os.environ, dict.fromkeys(keys, "private")):
            for backend in ["chatgpt", "ollama"]:
                self.assertFalse(keys.intersection(runner.environment(backend, "/empty")))
        self.assertEqual(runner.environment("ollama", "/empty")["CODEX_HOME"], "/empty")

    def test_reject_api_login_and_remote_ollama(self):
        with patch.object(runner.subprocess, "run", return_value=SimpleNamespace(stdout="API key", stderr="")):
            with self.assertRaises(ValueError):
                runner.check_backend("chatgpt", None)
        with patch.object(runner, "local_api") as api:
            api.side_effect = [{"models": [{"name": "alias"}]}, {"model_info": {"a": 1}, "remote_host": "test"}]
            with self.assertRaises(ValueError):
                runner.check_backend("ollama", "alias")
            with self.assertRaises(ValueError):
                runner.check_backend("ollama", "example:cloud")

    def test_final_answer_and_safe_metadata_only(self):
        tool = {"type": "mcp_tool_call", "server": "taxfront", "tool": "ordinary_tax_2025",
                "status": "completed", "arguments": "private", "result": {"content": "private"}}
        message = {"type": "agent_message", "text": "answer"}
        raw = events({"type": "agent_message", "text": "private"}, tool, message)
        result = runner.parse_events(raw, "assisted")
        self.assertEqual(result["text"], "answer")
        self.assertNotIn("private", json.dumps(result))
        self.assertEqual(result["turns"][0]["usage"]["totalTokens"], 28)
        self.assertIsNone(runner.paired.usage([result], True)["estimatedUsd"])
        with self.assertRaises(ValueError):
            runner.parse_events(raw, "self")
        for bad in [events(dict(tool, server="another"), message), events({"type": "command_execution"}),
                    '{"type":"turn.failed"}', '{"type":"item.completed","item":{"type":"agent_message","text":"partial"}}']:
            with self.assertRaises(ValueError):
                runner.parse_events(bad, "assisted")

    def test_bad_checksum_prevents_invocation(self):
        with patch("sys.argv", ["codex_local.py", "--backend", "chatgpt", "--case", "ty25-us-001", "--run"]), \
                patch.object(runner.bench, "preflight", side_effect=ValueError("Checksum mismatch")), \
                patch.object(runner, "check_backend") as login, patch.object(runner, "evaluate") as evaluate:
            with self.assertRaisesRegex(ValueError, "Checksum"):
                runner.main()
            login.assert_not_called()
            evaluate.assert_not_called()


@unittest.skipUnless(find_spec("inspect_ai"), "Install the Inspect requirements first")
class ManagerStudyTest(unittest.TestCase):
    def setUp(self):
        import manager_study as study
        self.study = study
        self.expected = dict.fromkeys(runner.bench.FIELDS | runner.bench.SUPPORT, 0)
        self.source = {"documents": [], "source": {}}
        self.calls = []

    def run_case(self, values, case=0, repeat=1):
        def invoke(source, stage, live, **options):
            self.assertIs(source, self.source)
            self.calls.append((stage, options))
            value = values[len(self.calls) - 1]
            if value is None:
                return {"failure": "generation_error", "turns": [], "calls": []}
            answer = "\n".join(f"{label} | private proposal {len(self.calls)} | {value if i == 0 else 0}"
                               for i, label in enumerate(runner.bench.FIELDS))
            usage = runner.telemetry({"input_tokens": 10, "output_tokens": 1})
            return {"text": answer, "turns": [usage], "calls": [], "latencyMs": 3}

        row = self.study.trial(runner.bench.CASES[case], repeat, self.source, self.expected, invoke)
        self.assertNotIn("private proposal", json.dumps(row))
        return row, self.study.summarize([row])

    def test_fixed_inputs_both_orders_and_scoring_after_generation(self):
        original = runner.bench.analyze

        def analyze(*args):
            self.assertEqual(len(self.calls), 6)
            return original(*args)

        with patch.object(runner.bench, "analyze", side_effect=analyze):
            row, result = self.run_case([1, 0, 1, 0, 0, 0])
        self.assertEqual(self.calls[:2], [("draft", {}), ("independent", {})])
        self.assertEqual(row["unavailable"], [])
        for i, (stage, opts) in enumerate(self.calls[2:]):
            self.assertEqual(stage, "manager")
            self.assertEqual(set(opts), {"draft", "review", "evidenceFirst"})
            self.assertEqual(opts["evidenceFirst"], i % 2 == 1)
            self.assertIn("private proposal 1" if i < 2 else "private proposal 2", opts["draft"])
            self.assertIn("private proposal 2" if i < 2 else "private proposal 1", opts["review"])
        self.assertEqual(result["decisions"]["controlDraftFirst"]["lostExact"], 1)
        self.assertEqual(result["contrasts"]["policyDraftFirst"]["fixedLines"], 1)
        self.assertEqual(result["contrasts"]["orderControl"]["fixedReturns"], 1)
        self.assertEqual(result["experimentUsage"]["totalTokens"], 66)

    def test_rotation_recovery_and_no_retries(self):
        row, result = self.run_case([1, 1, None, 0, 1, 1], case=1, repeat=2)
        self.assertEqual(len(self.calls), 6)
        self.assertEqual(row["unavailable"], ["controlReviewFirst"])
        self.assertEqual(result["contrasts"]["policyReviewFirst"], {"pairs": 0})
        self.assertEqual(result["contrasts"]["policyDraftFirst"]["pairs"], 1)
        self.assertEqual(result["decisions"]["evidenceReviewFirst"]["recovered"], 1)
        self.assertIsNone(result["experimentUsage"]["totalTokens"])

    def test_no_manager_without_two_proposals(self):
        row, result = self.run_case([None, 0])
        self.assertEqual(len(self.calls), 2)
        self.assertEqual(list(row["scores"]), ["independent"])
        self.assertEqual(len(row["unavailable"]), 5)
        self.assertTrue(all(c == {"pairs": 0} for c in result["contrasts"].values()))

    def test_options_are_exclusive(self):
        with patch("sys.argv", ["codex_local.py", "--backend", "chatgpt", "--all",
                                "--manager-study", "--optional-tools"]), patch("sys.stderr"), \
                self.assertRaises(SystemExit) as error:
            runner.main()
        self.assertEqual(error.exception.code, 2)
