# TaxFront prompt collection

The Accountant evaluation baseline is [TY2025 federal Form 1040](benchmark/ty25-us.txt).
The local runner uses the same model as TaxFront’s Accountant. It sends one prompt
and the original PDF attachments per synthetic case. It leaves out the dashboard’s
2024 preparation prompt, user identifiers, Firestore access and calculation tools.
This gives a single-agent reference for evaluating tools and verification later.

## Run the federal baseline

From the repository root with Node 22 and Python 3.12, install and build Functions
and prepare all ten requests without calling a model.

```sh
npm ci --prefix functions --ignore-scripts
npm run build --prefix functions
python tests/taxcalcbench/accountant.py --fetch
```

The first run downloads only the pinned PolicyEngine manifest and ten federal
TaxCalcBench fixtures. Later runs can omit `--fetch`. The runner verifies file
checksums before generation. Dry runs do not produce an accuracy score.

To send a single verified case to Gemini, configure `GEMINI_API_KEY` locally
and explicitly enable inference. This may incur provider charges. Omit
`--case` to run all ten.

```sh
python tests/taxcalcbench/accountant.py --case ty25-us-001 --live
```

Results stay in the ignored `tests/taxcalcbench/results/` directory. Each report
records the model, corpus and adapter revisions, template and request digests,
per-line match flags and response-format diagnostics. It omits raw prompts,
documents, answer amounts and generated text. Do not commit populated cases,
model outputs or credentials.

### Reading the scores

- **Strict** requires an exact match on all 19 federal targets. **Lenient**
  allows a difference of up to $5 on each target. Counts for individual lines
  are also reported. Neither score certifies a return for filing.
- The TY2025 parser matches the exact label in the first pipe-delimited column.
  A missing reference element or a missing, duplicate, blank or unparseable answer
  defaults to zero. Check `format` and `fallback_matches` alongside the totals.
  The template allows blank fields. A zero match by itself cannot establish
  that the model calculated a value.
- The [Core benchmark](../README.md) scores explicit, supported amounts. Its
  denominator differs from this all-target evaluation.

## Catalog

| Template | Inputs | Scored targets |
| --- | --- | ---: |
| [TY2024 federal 1040](benchmark/ty24-us.txt) | Structured JSON | 19 |
| [TY2025 federal 1040](benchmark/ty25-us.txt) | PDFs and remaining JSON | 19 |
| [California 540](benchmark/ty25-ca.txt) | PDFs and remaining JSON | 14 |
| [Illinois IL-1040](benchmark/ty25-il.txt) | PDFs and remaining JSON | 15 |
| [New York IT-201](benchmark/ty25-ny.txt) | PDFs and remaining JSON | 18 |
| [Virginia 760](benchmark/ty25-va.txt) | PDFs and remaining JSON | 16 |

The four states are reference templates only. Keep the [web hint](benchmark/web-hint.txt)
for separately labeled search-enabled experiments. The [Virginia table](benchmark/va-table.txt)
fragment belongs to cases 002, 003 and 007. The [joint allocation](benchmark/va-joint.txt)
fragment belongs to 005, 006 and 007. The federal baseline uses none of these fragments.

### TaxFront experiments

These draft roles are independent additions. They have no measured advantage yet.

1. [Reader](taxfront/01-reader.txt) records sources, duplicate forms and missing facts.
2. [Accountant](taxfront/02-accountant.txt) reports dependencies and calculation methods.
3. [Independent verifier](taxfront/03-verifier.txt) needs a separate context with original inputs.
4. [Manager](taxfront/04-manager.txt) reconciles the two frozen results and flags disagreements.

Keep the case set, model and tool permissions fixed when comparing variants. Use a
deterministic formatter for draft JSON results and preserve unresolved lines.
The host application must enforce separation and tool access.

## Sources and use

Evaluation only. Retain the [evaluation notice and canaries](CANARY.txt) and
[MIT license](LICENSE). Exclude this material and its derivatives from training.

Column Tax’s [TY24 template](https://github.com/column-tax/tax-calc-bench/blob/d838560c5a02038fa0628b6dbec1e5a7e827dbb9/tax_calc_bench/ty24_prompt.py),
[TY25 builder](https://github.com/column-tax/tax-calc-bench/blob/d838560c5a02038fa0628b6dbec1e5a7e827dbb9/tax_calc_bench/ty25_prompt.py)
and [form definitions](https://github.com/column-tax/tax-calc-bench/blob/d838560c5a02038fa0628b6dbec1e5a7e827dbb9/tax_calc_bench/ty25_scoring.py)
were rendered with neutral placeholders. Those modules match the
[pinned benchmark](https://github.com/column-tax/tax-calc-bench/tree/fdfe0db992ae9033f5b8b942633181a3596da64c).
[ty25-us-fields.json](../ty25-us-fields.json) contains the 19 federal label and XML tag pairs.
The runner follows the [upstream evaluator](https://github.com/column-tax/tax-calc-bench/blob/fdfe0db992ae9033f5b8b942633181a3596da64c/tax_calc_bench/tax_return_evaluator.py)
and uses the [PolicyEngine fixture manifest](https://github.com/PolicyEngine/policyengine-taxcalcbench/blob/9bae02f21fb38a92c9a9288e4bab9dbcb5ceee2d/taxcalcbench_pe/ty25_manifest.json).
