# Add Rust New Jersey and self-employment tax estimates

## Why

The browser applies an unversioned top marginal rate to all state income and
reuses federal taxable income. The accountant's Schedule SE tool uses only
2024 rates and omits wage-base usage and the $400 net-earnings threshold.

## What changes

- Replace the state approximation with New Jersey Table A/B resident ordinary
  rate-schedule estimates, supporting tax years 2024–2027.
- Require separate NJ taxable income and remove unimplemented state choices.
- Add ordinary Schedule SE estimates for 2024–2027 with annual wage-base limits,
  covered wages and a deductible-half result.
- Expose both through the existing shared WASM artifact and adapter.
- Integrate NJ estimates in React and the accountant, and replace the existing
  Schedule SE tool while retaining its historical default.
- No new runtime packages. State deduction eligibility, residency allocation,
  filing thresholds, credits, additional Medicare tax, and final return
  calculations remain outside the scope of these rate estimates.
