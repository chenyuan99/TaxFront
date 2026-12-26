# Add a scoped federal return estimate API

## Why

TaxFront's browser worksheet composes ordinary federal tax, Schedule SE, deductions and payment comparisons in TypeScript. Native and WASM consumers need one reusable deterministic calculation.

## What changes

- Add typed Rust and WASM APIs for ordinary resident estimates covering 2024–2027 and all supported filing statuses.
- Accept caller-confirmed base deduction or independently determined deduction and optional federal payments.
- Preserve signed ordinary income and AGI, exact cents and existing scalar API compatibility; reject overflow and invalid input.
- Prepare version 0.3.0 with separate candidate packaging and CI. Keep deployed consumers pinned to 0.2.1 until validated publication.

## Non-goals

Form 1040 liability, credits, preferential rates, residency or deduction eligibility determination, penalties, official forms, e-filing, NJ calculation composition.
