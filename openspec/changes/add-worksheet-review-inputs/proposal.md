# Show worksheet input recap

## Why

The estimate review shows derived values but not the exact inputs used. Users cannot verify that their entries or optional choices were represented correctly without leaving review.

## What changes

Display an input-only recap on Review using accessible description lists grouped by section. Only active state/payment/deduction amounts appear; blank optional amounts are explicitly marked as treated as zero. Existing estimates, eligibility rules, SDK, and PDF exports are unchanged.

## Impact

- Affected spec: tax-filing
- Affected code: frontend local worksheet workflow and regression tests.
- Tracking: #114
