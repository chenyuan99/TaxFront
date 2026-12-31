## Why

Above the full-year resident threshold both public estimates require a separate NJ taxable income amount. Users with state deductions have to work out line 42 themselves and can easily subtract the property deduction twice.

## What Changes

- Offer an optional preview of NJ-1040 lines 38, 39 and 42 for 2024 and 2025 on /calculator and /start.
- Accept amounts the user has already determined, check the property deduction limit and require confirmation before copying the result.
- Validate grouping before using NJ income amounts. A pasted `10,000,00` must stay visible for correction instead of becoming a million dollars.
- Preserve keyboard selections across grouping changes, identify the income used in the calculator result and connect each preview error to its control.
- Keep direct entry, the current rate estimate, existing file versions and official PDF restrictions.

## Capabilities

### Modified Capabilities

- tax-calculator
- tax-filing

## Impact

Shared browser inputs and local arithmetic only. No new dependency, API, SDK build, persistent fields or change to eligibility, payments or official forms.
