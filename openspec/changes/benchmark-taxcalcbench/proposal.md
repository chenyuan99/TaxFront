# Measure federal return estimates against TaxCalcBench

## Why

The existing conformance suite tests isolated components. We also need a reproducible
baseline for amounts calculated from complete questionnaires, with visible limits on
what the estimator covers.

## What Changes

- Run the frontend's pinned federal WASM estimator on the 51 verified TY24 cases.
- Reuse PolicyEngine's questionnaire mapping, line definitions and scoring.
- Track coverage, differences and a reproducible aggregate baseline separately from
  the performance benchmark. Keep fixture data and detailed results local.

## Impact

Only the benchmark, documentation and test automation change. Production calculations,
filing flows and the accepted tax-filing requirements are unchanged.
