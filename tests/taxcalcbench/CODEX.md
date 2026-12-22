# User-run Codex experiment

Use the [paired experiment setup](EXPERIMENT.md#quick-start), Poppler's
`pdftotext` and the Codex CLI. The CLI integration was exercised with
0.172.0-alpha.2 and a simulated loopback model. Run from the repository root.
No Gemini key is needed.

```sh
# Fetch pinned public fixtures if missing, verify checksums and extract PDF text.
# Leaving off --run always stops before model access.
python tests/taxcalcbench/codex_local.py --backend ollama --case ty25-us-001 --fetch
```

Choose one backend for a full experiment.

- **Ollama** uses Codex in OSS mode with a local server on 127.0.0.1 port
  11434. Use an installed local model that supports tools and enough context.
  Replace MODEL:TAG with its exact installed name. The runner rejects remote
  model metadata. Use a trusted local Ollama instance with cloud disabled.
- **ChatGPT** requires Codex signed in with ChatGPT. Inference sends synthetic
  questionnaires, extracted text and relevant proposals and tool responses
  to OpenAI and consumes plan usage. API keys are omitted from the Codex
  environment. There is no automatic fallback between backends.

```sh
python tests/taxcalcbench/codex_local.py --backend ollama --model MODEL:TAG --case ty25-us-001 --run
python tests/taxcalcbench/codex_local.py --backend chatgpt --case ty25-us-001 --run
```

Each complete trial starts seven ephemeral Codex sessions. Only the assisted
reviewer gets the three local TY25 calculators over stdio MCP. No global MCP
registration is necessary. Shell tools and web search are disabled. A model
can make multiple calls within one CLI turn. Use --all instead of --case
for ten returns and --repeats 3 for three trials per case.

D also requires [two local calculator checks](EXPERIMENT.md#required-checks-in-strategy-d)
before its Manager runs. Only D's Manager receives these checks, which are
independent of voluntary MCP calls. The ChatGPT backend sends this evidence
to OpenAI. Use `--optional-tools` to reproduce the earlier access-only
experiment. Check `calculatorProtocol` and `verification` in the report.

Inspect the ignored results/paired-codex-*.json reports. Counts represent CLI
turns, latency includes startup and API prices are unknown. The model name
is the requested selection. The CLI may choose its default if omitted.
Keep results separate from the Genkit PDF experiment. Layout extraction can
lose evidence and the CLI has its own instructions and tool budgets.

## Data boundary

Only checksum-verified synthetic fixtures are supported. The runner does
not anonymize documents. Never put personal records in benchmark fixtures,
prompts or CLI sessions. MCP runs after the first prompt has been sent.

For a future personal-data flow, extract fields on-device before upload.
Keep original PDFs, OCR text, filenames, names, taxpayer and employer IDs,
birth dates, bank details and alias maps on-device. Send only explicitly
approved fields and derived facts. Check every tool response too. Local
detectors such as [Presidio](https://github.com/data-privacy-stack/presidio)
can flag residual identifiers. Exact financial amounts can still identify
people. Block unexpected fields and let the user inspect the outbound
payload. These production safeguards are outside the benchmark.
