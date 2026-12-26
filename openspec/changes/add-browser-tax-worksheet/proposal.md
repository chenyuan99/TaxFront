# Add a guided browser-local tax worksheet

## Why

TaxFront's existing calculators are standalone. A guided preparation
workspace helps a user organize same-year amounts and understand the
calculation chain without requiring an account or document uploads.

## What changes

- Provide a public /start route with TaxFront-styled introductory support
  information, a five-step worksheet and a review breakdown.
- Compose the existing Rust/WASM federal, ordinary Schedule SE, base standard
  deduction and NJ rate-schedule APIs with exact bigint cents.
- Keep entered values in memory only and disclose calculation and filing limits.
- Link the workflow from the public calculator and existing application navigation.

This change does not copy third-party UI or code, determine eligibility,
generate forms, handle personal identifiers, save drafts, or submit returns.
