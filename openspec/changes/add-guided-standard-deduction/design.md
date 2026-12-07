## Context

The current immutable v0.3.0 Rust/WASM SDK accepts a confirmed base amount or an independently determined deduction. Its base values are authoritative for the supported years/statuses. This feature extends the local worksheet, not its published SDK or the filing scope.

## Decisions

- Keep the new annual adjustment constants in a pure typed helper. Document IRS primary sources and use bigint cents throughout.
- Require explicitly confirmed eligibility; treat unknown dependency or MFS spouse itemization as incomplete. An MFS spouse who itemizes disqualifies the standard estimate.
- The optional UI computes an estimate for the selected year/status, previews base and additions, then copies only the explicitly applied amount into the existing entered deduction path. It never stores eligibility answers, and changing the year or status clears the entered amount.
- Reuse existing money parsing/formatting, existing worksheet export/import schema and actual compiled WASM return estimator. No new dependencies.
- Do not compute separate enhanced senior deduction, itemized deductions, special MFS spouse adjustments, residency or filing status eligibility.

## Testing

Unit coverage includes dependent floor/crossover/cap, all years and filing statuses, age/blindness additivity, invalid amounts, unsupported cases, and the unchanged SDK path. Browser route coverage exercises explicit application, stale amount clearing and no Firebase/network input transmission.
