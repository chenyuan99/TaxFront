# TY25 standalone Accountant experiment

This is the Gemini 4 Carbon single-pass control for a future paired comparison. Each trial
uses the same [federal Accountant prompt](prompts/README.md), questionnaire,
PDFs, Genkit model and 19-line grader. Inspect AI schedules trials and computes
the mean strict pass rate. The redacted report preserves all line scores and
attribution. Inspect has no inference provider and sees only trial identifiers
and the strict score. The expected XML stays on the grading side of the bridge.

## Quick start

Use Node 22 and Python 3.12 from the repository root.

```sh
npm ci --prefix functions --ignore-scripts
npm run build --prefix functions
npm ci --prefix tests/taxcalcbench --ignore-scripts
python -m venv venv
. venv/bin/activate
python -m pip install -r tests/taxcalcbench/requirements-inspect.txt
python -m unittest discover -s tests/taxcalcbench -p test_experiment.py
python tests/taxcalcbench/experiment.py --fetch --case ty25-us-001
```

The last command verifies the case and prepares a request. It sends no model
requests and generates no accuracy score. Omit `--case` to prepare all ten
returns. Omit `--fetch` once the required inputs are cached.

## Run the control

Set `GEMINI_API_KEY` in the local environment. Each live trial can incur charges.
One trial per case is the default. The local runner supports one to three repeats.
The workflow uses `--concurrency 3` for longer Carbon requests. Local runs
default to one at a time. The benchmark allows 30 minutes for the HTTP response.
Compare each trial by case and repeat, independent of completion order.
The model uses the provider default reasoning level. Label the transport
and reasoning setting when comparing against external results.

```sh
python tests/taxcalcbench/experiment.py --fetch --live --case ty25-us-001
python tests/taxcalcbench/experiment.py --fetch --live
```

To run the ten cases once in GitHub Actions, open **TaxCalcBench → Run workflow**,
select `main` and enable `live_accountant`. Only the first attempt of this explicit
dispatch supplies the repository's `GOOGLE_GENAI_API_KEY` to the generation step.
PRs and reruns use offline checks. The redacted artifact expires after seven days.
To resume a contiguous unscored suffix, set `first_case` to its first ID,
for example `ty25-us-003` after completing 001 and 002. This runs every case
from 003 through 010. The local equivalent is `--from-case ty25-us-003`.
Inspect prior artifacts for overlap before dispatch. Interrupted requests can
still incur charges. For noncontiguous gaps use individual local `--case` runs.

The separate `check_agent_tools` option verifies a Genkit round trip with
the local standard deduction tool on a synthetic 2024 input. It runs after
the report is saved and has its own provider charges outside the score and
cost totals. It can also run alone. Leave both options off for offline checks.

To reproduce the scorer on previously saved synthetic responses, use
`python tests/taxcalcbench/experiment.py --fetch --replay /path/to/answers`.
Provide one `<case>.md` per case. Replay never calls a model. It cannot measure
generation costs or establish who generated a response. Do not pool these
external observations with live trials.

## Interpret the report

- Inspect `tests/taxcalcbench/results/experiment-*.json`. Each row pairs by
  `case` and `repeat`. Verify the corpus revision, template, request digests
  and served version before comparing runs. For a model-only comparison use
  `promptSha256` for the rendered text and PDFs. The full `requestSha256`
  changes with the model. Run 50930382775 predates the prompt digest and used
  a 2.5 Flash alias that returned 3.5 Flash-Lite. Report the number of unique cases
  separately from repeated trials. Repetitions are correlated.
- Live runs continue after individual failures without Inspect retries.
  The job fails if any trial is missing. Check `unscoredTrials` and report
  coverage separately. Scores and cost estimates cover only completed trials.
  A failed preflight stops before generation. Inspect sample logging is disabled
  and temporary logs are removed. Combine disjoint partial reports only after
  verifying matching inputs, configuration and unique case/repeat pairs.
- Divide `strict_returns` and `lenient_returns` by `returns`, and `exact` and
  `within_5` by `targets`. See [attribution](prompts/README.md#diagnosing-a-miss).
- `latencyMs` measures the Genkit generation including provider wait time.
  It excludes Node startup, fixture loading and grading. `servedModel` is
  provider-reported. The [requested alias can be redirected](https://ai.google.dev/gemini-api/docs/deprecations).
- `estimatedUsd` uses the dated [standard Gemini API rates](https://ai.google.dev/gemini-api/docs/pricing#gemini-4-carbon)
  under `usdPerMillionTokensByModel` in the report. Subtract cached input before applying full input
  rates and bill output plus thinking at the output rate. Omitted cache and
  thinking counters contribute zero when the total reconciles. Unknown model
  versions or missing or inconsistent totals leave the estimate null. A total
  requires all trials to be priced. Billing tiers and discounts can differ.
- Follow the [evaluation-only restrictions](README.md). Keep identifiers,
  raw answers, credentials, populated examples and reports out of version control.

## Planned comparison with and without assistance

The [upstream runner](https://github.com/column-tax/tax-calc-bench/blob/d838560c5a02038fa0628b6dbec1e5a7e827dbb9/tax_calc_bench/tax_return_generator.py)
uses Google Interactions with explicit reasoning effort and a 131,072-token
long-decode budget for no-tool Carbon. Its optional web search changes evidence
access. Treat those as external comparisons. For the TaxFront experiment, keep
Genkit, model version, reasoning setting, inputs, final format and grader fixed.

For each case and repetition, freeze one standalone draft in memory. Score it
unchanged as the control. Fork these conditions before revealing any grades.

| Condition | Extra work after the shared draft | Question |
| --- | --- | --- |
| A. Standalone | None | How accurate is one attempt? |
| B. Self-review | Critique the draft using the original inputs, then reconcile | Does extra inference help? |
| C. Independent review | Compute a second return from the original inputs in isolation, then reconcile | Does independence help beyond self-review? |
| D. Calculation tools | Repeat C with year-specific deterministic tools available to the verifier | What do the tools add? |

Use the same reconciliation procedure in B through D and equal model-call
and token limits for B and C. Report actual consumption including the shared
draft in each condition. Keep web search off. Freeze final answers before
scoring. Never send XML, grader feedback or attribution to any solver. Previous
redacted reports cannot reconstruct a draft for this paired experiment.

Start with the ten federal cases. Repeat each case three times and report
mean single-attempt strict success per case, then average over cases. Show
the paired corrections and regressions, within-$5 results, exact line matches,
fallback-zero matches, latency and estimated cost. Report missing trials and
unsupported tool coverage. Treat the ten cases as the independent units.
