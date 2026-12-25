# TaxCalcBench federal baseline

The [evaluation harness](../../harness/README.md) contains the runner code. Commands below remain supported and share the same inputs and results.

For the Inspect AI control, token counts, latency and estimated costs, see the [experiment guide](EXPERIMENT.md).

For the single-agent PDF evaluation, see the [TY2025 Accountant baseline and prompt collection](prompts/README.md).

Run Column Tax’s [TY24 TaxCalcBench](https://github.com/column-tax/tax-calc-bench/tree/fdfe0db992ae9033f5b8b942633181a3596da64c) through the same `@taxfront/core` WASM package pinned in [the frontend](../../frontend/package.json). The [PolicyEngine adapter](https://github.com/PolicyEngine/policyengine-taxcalcbench/tree/9bae02f21fb38a92c9a9288e4bab9dbcb5ceee2d) supplies the verified corpus, household and financial mappings, Form 1040 targets, XML reader, limitation rules and scoring. TaxFront supplies the calculation. This run does not invoke the PolicyEngine US microsimulation model or an LLM.

**Evaluation only.** Keep inputs, reference returns, predictions and reports out of training, fine-tuning, reinforcement learning, distillation and synthetic training-data generation. Retain the notice and both canaries in any derived reports. See the [upstream terms](https://github.com/column-tax/tax-calc-bench/blob/fdfe0db992ae9033f5b8b942633181a3596da64c/README.md#evaluation-only-do-not-use-for-training) and [PolicyEngine license](https://github.com/PolicyEngine/policyengine-taxcalcbench/blob/9bae02f21fb38a92c9a9288e4bab9dbcb5ceee2d/LICENSE).

## Reproduce from the repository root

Use Python 3.12 and Node 22 or 24. Install the locked frontend dependencies once. No third-party Python packages are required.

```sh
npm ci --prefix frontend --ignore-scripts --omit=dev --no-audit --no-fund
python tests/taxcalcbench/fixtures.py
python -m unittest discover -s tests/taxcalcbench
python tests/taxcalcbench/run.py --check
```

Only the first two commands need network access. The fetcher checks [adapter.lock.json](adapter.lock.json) before loading adapter code. It downloads the 102 fixture files named in PolicyEngine’s manifest and verifies their SHA-256 checksums and case roster. The offline runner rechecks these pins and fails on a missing engine, unexpected version, invalid data or incomplete response.

Run without `--check` to generate a candidate. Inspect `results/summary.json` and `results/details.json` locally. The check compares the summary, including a digest of every scored and unscored row, against [baseline.json](baseline.json). For intentional changes, investigate the differences and copy only the reviewed summary to `baseline.json`. Never commit the cache or per-case details.

## TaxFront Core 0.3.0 results

Across 51 returns the XML explicitly reports 497 non-wage targets. **157 were comparable (31.6%) and 146 of those matched (93.0%).** These are line-level observations on selected cases. They cannot establish whole-return accuracy. A return can have just one scored line.

| Form 1040 line | Explicit amounts | Scored | Exact | Different |
| --- | ---: | ---: | ---: | ---: |
| 9 · Total income | 51 | 38 | 38 | 0 |
| 10 · Adjustments | 13 | 2 | 2 | 0 |
| 11 · Adjusted gross income | 51 | 31 | 30 | 1 |
| 12 · Deduction | 51 | 41 | 41 | 0 |
| 15 · Taxable income | 39 | 23 | 23 | 0 |
| 16 · Tax | 38 | 22 | 12 | 10 |
| Remaining 12 targets, including total tax, credits and settlement | 254 | 0 | 0 | 0 |

Of 51 returns, 33 matched every scored amount, 11 had a difference and 7 had no scored amount. W-2 input mapping (1a) separately matched all 45 explicit wage amounts. None of the returns had full coverage. Avoid comparing this percentage to a model that scores a different set of lines.

### What differed

- **Line 16** — All ten differences ranged from −$4 to +$1. For each, line 15 matched and the reference amount agreed with the [2024 IRS Tax Table](https://www.irs.gov/pub/irs-prior/i1040tt--2024.pdf) at the reported taxable income and filing status. The [engine](../../crates/tax-core/README.md) uses the ordinary rate schedule. The table check was a separate diagnostic and supplies no input to the benchmark.
- **Line 11** — One AGI was $1 higher. The engine retained cents through subtraction. Subtracting the separately rounded line 10 from rounded line 9 reproduced the reference. Both diagnostics leave the original scores intact.

## How scope is determined

- Only the questionnaire enters the projection. The bridge receives filing status, year, deduction units and integer cents. It calls `estimateFederalReturn` before the scorer reads the XML. Line 10 is the difference between the engine's total income and AGI.
- Aggregate filers’ W-2 box 1 wages by reversing the adapter's pre-deferral gross-up. Include taxable interest, ordinary dividends, unemployment, stated taxable retirement income, Alaska dividend, Schedule C net and early withdrawal penalties. Use the business owner's covered wages for Schedule SE. The standard deduction uses the engine’s base and additional amounts for age and blindness.
- Suppress affected lines for Social Security, capital gains, multiple Schedule SE earners, unsupported adjustments, dependent or itemized deductions, potential QBI and preferential rates. The scoped estimate cannot represent a complete line 24 or settlement. PolicyEngine’s family, financial and answer-key limitations can exclude further comparisons.
- Each of the 969 case-line pairs has one status. Unsupported takes precedence, then absent XML, then known limitations. Compare remaining amounts using PolicyEngine's nearest-dollar rounding with ties away from zero. A missing XML tag never means zero. The 18-target distribution excludes the wage diagnostic.
