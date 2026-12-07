## Why

The browser worksheet currently calculates the base standard deduction only when users independently confirm no eligibility adjustments are required. Offer scoped help for dependents, age/blindness adjustments and separate returns without modifying the immutable TaxFront Core v0.3.0 release.

## What Changes

- Add a pure integer-cent deduction calculation helper using the existing SDK base amount and verified annual IRS adjustments.
- Collect explicit eligibility and dependent status, qualifying age/blindness boxes, and MFS spouse itemization.
- Provide a local preview and explicit apply action using the existing independently determined deduction input.
- Clear entered amounts when year or filing status changes; preserve worksheet file compatibility and avoid persisting any new answers.

## Impact

- Affected specs: tax-filing
- Affected code: frontend worksheet service helper and deduction UI; no package or release changes
- Tracks #117, #118, #119, #120
