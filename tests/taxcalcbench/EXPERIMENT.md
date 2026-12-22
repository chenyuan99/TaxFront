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
Use a new dispatch only when you intend to pay for another run.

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
- Use complete reports only. The harness stops on a failed trial without an
  Inspect retry. A partial report includes only completed trials and excludes
  any charges for the failed request. A failure before the first score produces
  no report. Inspect sample logging is disabled and temporary logs are removed.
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
