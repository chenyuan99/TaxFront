# Add explicit browser-local worksheet save and restore

## Why

The worksheet now supports the published federal estimate SDK and payments, but refreshing or closing the page loses all entered amounts. A portable draft file lets users resume without an account, server, or browser persistence.

## What changes

- Download a versioned JSON input-only worksheet at any editing or review step.
- Restore from an explicitly selected local file on the introduction page; start at tax basics and reconfirm deduction eligibility.
- Validate size, schema, year, status, field types and exact monetary syntax before replacing a draft.
- Keep the existing local PDF report and calculation engine unchanged.

No tax rule, official form mapping, automatic save, cloud storage, identifier, encryption feature, or published SDK change.
