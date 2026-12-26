# TY25 Accountant experiments

This is the Gemini 4 Carbon single-pass control for the [paired comparison](#paired-review-experiment). Each trial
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

## Paired review experiment

**Research question.** Does an independent second calculation improve strict
return success compared with reviewing the same draft at the same model-call
budget? This local runner uses the Accountant model and federal benchmark
prompt. The production Auditor and dashboard stay outside this experiment.

Follow the installation steps in [Quick start](#quick-start) through the pip
install. Run these from the repository root.

```sh
# No key, fixture download or network call. Includes a real WASM tool exchange.
python tests/taxcalcbench/paired.py
# Optional preflight of all 10 pinned inputs. No model calls or scores.
python tests/taxcalcbench/paired.py --all --fetch
```

The scripted demo supplies a toy questionnaire and placeholder attachment.
The mocked provider makes one deliberate line error in A and corrects it in
B, C and D. Expect one AB correction and zero BC changes. These scores are a
wiring check. Exclude demo reports from all model comparisons.

Live runs require a Gemini key and explicit selection. Each complete trial
uses seven Genkit stages and up to nine model turns including tool follow-ups.
A full three-repeat evaluation can use up to 270 turns. Costs vary with
reasoning and input length. Only run these commands if accepting charges.

```sh
python tests/taxcalcbench/paired.py --case ty25-us-001 --fetch --live
python tests/taxcalcbench/paired.py --all --repeats 3 --live
```

### Planned comparison with and without assistance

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
| B. Self-review | Recompute with access to the draft, then reconcile | Does extra inference help? |
| C. Independent review | Compute a second return from the original inputs in isolation, then reconcile | Does independence help beyond self-review? |
| D. Checked review | Repeat C with tool access and supply two mandatory local checks to the Manager | Does calculator evidence improve the final return? |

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

### Required checks in strategy D

Both runners default to `required-v2`. After D produces its independent
proposal, the harness runs the TY25 Rust/WASM calculators locally, even if
the reviewer chose no tools. It reads filing status from the pinned
questionnaire. It compares the base standard deduction with line 12e and
ordinary rate-schedule tax on line 15 with line 16. It rounds the estimates
to whole dollars and sends them with agreement flags only to D's Manager.
Neither the shared draft nor the reference XML enters these calculations.

A difference calls for review. Itemization, eligibility, age, blindness,
the IRS Tax Table and special rates can all explain differences. No amount
is overwritten. Self-employment remains optional because the proposal
does not reliably identify each person's covered wages and net profit.

The three lines must each contain one explicit nonnegative whole-dollar
amount. Ambiguity, missing inputs, unknown status or failed calculations
skip D's Manager and mark the experiment incomplete. The grader keeps the
review score and all other arms. The grader's zero fallback never supplies
a calculator input.

Read `calculatorProtocol` before comparing runs. Use `verification.completed`
for proposals checked by both calculators and `verification.outcomes` for
failure counts. The per-trial D stage records agreement and elapsed time
without dollar values. Verification time is included in D's latency.
`toolCalls` counts calls initiated by the model separately. Adding
`--optional-tools` to either runner reproduces the access-only protocol
(`optional-v1`). Historical reports without this field used optional tools.
Keep those experiments separate.

### Protocol and reporting

- In each trial a fresh Node process handles each stage. B and C share
  instructions, model, original documents, provider defaults and one
  reconciliation call each. Only B sees the draft during review. Actual
  token consumption may differ. D receives the C prompt plus TY25 base
  standard deduction, ordinary rate-schedule and ordinary self-employment
  tools. These are scoped estimates. No tool supplies a complete return.
  Genkit allows D two extra tool rounds. CD includes tool access, any
  extra tool turns and, in required mode, the calculator evidence in
  reconciliation. Report actual tool use even when it is zero.
- The Manager gets the evidence and two unlabeled-by-strategy proposals.
  All arms use the same reconciliation instructions. Only required D adds
  the comparison results and their limits.
  Review order rotates across cases and repetitions. Each group is frozen
  before grading. Keep report artifacts private and evaluation-only.
- In `results/paired-live-*.json`, BC is the primary contrast (C minus B).
  Use AB for extra review, AC for the full change and CD for the calculator intervention.
  `strictDeltaPerPlanned` averages within each case, then across cases.
  Missing outputs are unsuccessful for this measure. Corrections and
  regressions use only completed pairs. Line, fallback and attribution
  counts use only scored returns. Check both coverage and paired sample size.
- `byArm` includes shared draft work in each strategy. `experimentUsage`
  counts it once. Generation time sums stage durations for completed returns
  and excludes subprocess setup. Inspect per-turn finish reasons and token
  counts. Incomplete telemetry leaves total cost unknown. `knownUsd` covers
  only priced turns. Never add the four arm costs together.
- Missing drafts skip downstream work. A failed review skips only its
  Manager. A failed Manager leaves sibling arms intact. Exhausted output
  budgets and empty responses are unavailable even if a partial answer was
  returned. The runner checkpoints redacted outcomes after each case/repeat,
  performs no automatic retries and exits unsuccessfully for incomplete runs.
  A checkpoint left by interruption lacks the final aggregates. Inspect its
  IDs before authorizing any additional generation.

### Does self-review itself help?

B includes both review and reconciliation. To isolate review, use
`reviewEffects.B.draftToReview`. Compare the number of wrong returns fixed
with the number of correct returns broken. Also check line changes and
fallback-zero matches. A revision can repair a line without fixing the return.
Use `reviewEffects.B.reviewToManager` to attribute any further changes.
These diagnostics use the same generations and the same deferred grading.
If the Manager fails, the review remains scorable. Check completed pairs
before interpreting differences. C and D have the same diagnostics.

B is a fresh session using the same model with the draft visible. C hides
the draft. Both can repeat the same reasoning errors. A positive BC result
would support hiding the draft under this protocol. Ten cases are a pilot.

For user-run Codex with local tools, see [Codex setup](CODEX.md).
