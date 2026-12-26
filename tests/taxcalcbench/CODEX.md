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

## Manager comparison

Use `--manager-study` for a separate six-session experiment on the same
pinned federal inputs. This flag is incompatible with `--optional-tools`.
Start with a preflight. Add `--run` only when ready to consume plan usage.

```sh
python tests/taxcalcbench/codex_local.py --backend chatgpt --manager-study --case ty25-us-003 --fetch
python tests/taxcalcbench/codex_local.py --backend chatgpt --manager-study --case ty25-us-003 --run
```

Each case and repeat generates a standalone draft and a blinded independent
review once. Four fresh Managers receive the same two proposals and original
case documents. No session can call the calculators. The default prompt
matches C reconciliation. The evidence variant adds an instruction to
resolve disputed inputs from source documents and rules before recalculating
dependent lines. It requests brief citations in the existing explanation
column. The grader measures amounts only. It does not assess citation quality.

| Report slot | Manager instructions | First proposal | Second proposal |
| --- | --- | --- | --- |
| controlDraftFirst | Original | Draft | Review |
| evidenceDraftFirst | Evidence | Draft | Review |
| controlReviewFirst | Original | Review | Draft |
| evidenceReviewFirst | Evidence | Review | Draft |

Manager execution order rotates by case index and repeat. Each trial keeps
the two proposals in memory only, grades after generation, and checkpoints
redacted results in `results/manager-*.json`. A missing proposal skips all
four Managers. A failed Manager leaves the other cells available. Neither
failure triggers a retry. Check `complete`, `unavailable` and the matched
pair count before interpreting differences.

- In `decisions`, `lostExact` counts failures when at least one input
  proposal was exact. `recovered` counts successes when neither was exact.
  Each statistic has its own denominator, `availableExact` or `neitherExact`.
- In `contrasts`, policy comparisons go from control to evidence at fixed
  order. Order comparisons go from draft first to review first at fixed
  policy. Only scored pairs count. A change in correctness does not establish
  which numbers were copied or prove that presentation order caused it.
- `experimentUsage` counts each actual session once. A ten-case pass uses
  up to 60 sessions. The four Manager results per trial share inputs and
  are correlated. Report unique returns and repeats separately. Targeted
  cases selected from earlier failures are diagnostic, not a test set for
  estimating population accuracy.
