# Enrolled Agent Practice Exams for Part 1, Part 2, and Part 3

This separate Accountant knowledge check uses the [IRS Special Enrollment
Examination samples](https://www.irs.gov/tax-professionals/enrolled-agents/sample-special-enrollment-examination-questions-and-answers).
The IRS wrote these public practice questions using law through December 31,
2025. They have never appeared on an actual SEE. The sets contain 20 items
each and do not reproduce a commercial practice book.

| Part | Subject | IDs |
| --- | --- | --- |
| [1](https://www.irs.gov/tax-professionals/enrolled-agents/see-sample-test-questions-part-1) | Individuals | see-1-01 through see-1-20 |
| [2](https://www.irs.gov/tax-professionals/enrolled-agents/see-sample-test-questions-part-2) | Businesses | see-2-01 through see-2-20 |
| [3](https://www.irs.gov/tax-professionals/enrolled-agents/see-sample-test-questions-part-3) | Representation, Practices, and Procedures | see-3-01 through see-3-20 |

## Prepare and replay

Run these from the repository root with Python 3.12. The first command
downloads three public pages. Each part must match the pinned normalized
questions, options and keys before any inference. Later runs can use the
ignored local cache. A source change requires review before repinning.

```sh
python tests/taxcalcbench/see.py --fetch
python tests/taxcalcbench/see.py --part 2 --question 17
python -m unittest discover -s tests/taxcalcbench -p test_see.py
```

Use `--replay choices.json` for an offline JSON object mapping selected IDs
to letters, for example `{"see-1-01":"B"}` for a synthetic single choice.
Select the corresponding question or provide the full set. Unknown IDs are
rejected. Missing answers produce a partial report and a nonzero exit.

## Optional live evaluation

Build Functions using the [experiment setup](EXPERIMENT.md#quick-start).
Set a Gemini API key in the environment. Each selected question incurs one
billable generation. Omitting both selectors means 60 questions.

```sh
python tests/taxcalcbench/see.py --live --part 1 --question 1
```

The Genkit bridge uses the Accountant model with a dedicated exam instruction
and one question at a time. No tools, production prompt, user records,
answer keys or references enter the request. No live runs occur in CI.
The standalone control is a knowledge probe. It does not extend dashboard
filing scope or certify professional competence.

Inspect `tests/taxcalcbench/results/see-*.json` for per-part and overall
accuracy. Only a single uppercase A–D after trimming whitespace is valid.
Incorrect, invalid and missing answers all count against accuracy. Keep
this public-sample metric separate from TaxCalcBench return accuracy.
Public questions may have appeared in model training.
