# Design and adoption decisions

Use the existing @taxfront/core 0.2.1 browser SDK for tax amounts, and exact bigint cents for this temporary orchestration. Never mutate the immutable published package. Confirm payments explicitly, reset opt-in when changing year, and distinguish federal payment comparison from combined tax components. Use separate nonnegative overpayment and shortfall semantics; equal amounts have zero difference. No data leaves browser memory.

Primary references: IRS Publication 505 (https://www.irs.gov/publications/p505) and https://www.irs.gov/individuals/tax-withholding-estimator-faqs. This comparison excludes credits, other taxes, penalties, applied prior-year overpayments and filing rounding. It is not Form 1040 liability or a refund calculation.

## Upstream review and iteration loop

- UsTaxes: AGPL-3.0; use for workflow and form coverage comparison only, no code port into Apache-2.0 core.
- PolicyEngine US and Filed OpenTax: AGPL-3.0; use as independent research references, do not copy.
- PSLmodels/Tax-Calculator: CC0; evaluate selected reference fixtures or algorithms for future Rust port after year/scope and provenance verification. No upstream code used in this change.
- Existing PDF Oxide: reuse draft builder; official form filling gated on #102.

Next increment: versioned Rust return model, credits and deductions, then preferential rates, then year-specific 1040 mapping. For each increment inspect main and open issues, compare upstream licenses and scope, write OpenSpec, implement synthetic tests, run native/WASM/browser CI, then review before merging. Never publish over an existing registry version.
