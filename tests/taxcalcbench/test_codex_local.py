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
