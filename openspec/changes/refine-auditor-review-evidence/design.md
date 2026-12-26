# Design

Keep the shared semantic document classification, aggregation and alias definitions rather than introducing parallel parsers for tax amounts. An original small helper handles W-2 extraction validation, Schedule B's independent threshold tests, and review-score validation. The extracted totals are incomplete, potentially overlapping evidence rather than verified tax-return figures.

Use the archived [2024 Schedule B instructions](https://www.irs.gov/pub/irs-prior/i1040sb--2024.pdf) to check the two thresholds, and [2024 W-2/W-3 instructions](https://www.irs.gov/pub/irs-prior/iw2w3--2024.pdf) for the federal/state field distinction. [IRS audit selection guidance](https://www.irs.gov/businesses/small-businesses-self-employed/irs-audits) distinguishes actual IRS selection methods from TaxFront's uncalibrated checklist score.

The score's severity weights and public response shape stay unchanged. Invalid groups, failed tool outputs, absent finding arrays and invalid severities return errors rather than low-priority success. The prompt describes local review items conservatively, without implying an omitted upload is illegal or an audit can be predicted. The deterministic 2024 checklist remains unchanged; this is not a filing-compliance engine.

## Pre-merge validation

A standalone Functions CI workflow runs locked dependencies, tests, and TypeScript build on Functions changes in pull requests and feature/fix branch pushes. The existing Firebase deployment workflow remains unchanged; no deployment or publication runs from this workflow.

## Reuse and licensing

Reuse TaxFront's existing shared TypeScript semantic helpers and Genkit tool API rather than copying a full tax engine or adding a dependency. IRS form instructions are used as authoritative rule references, not copied as code. No third-party implementation or license change is necessary for these focused improvements.
