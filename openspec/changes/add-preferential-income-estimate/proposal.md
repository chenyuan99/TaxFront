# Change: Add a scoped preferential-income estimate

## Why

The browser worksheet currently rejects qualified dividends and capital gains, so a common filer cannot include those amounts without incorrectly taxing them as ordinary income. The next bounded roadmap increment should support the IRS Qualified Dividends and Capital Gain Tax Worksheet while keeping complex Schedule D categories and official filing outside TaxFront's scope.

## What changes

- Add separate qualified-dividend and eligible net-capital-gain inputs to the browser-local worksheet.
- Require confirmation for the current pair of amounts. Editing either entry clears the previous confirmation, including one given before entering any income.
- Apply the year- and filing-status-specific 0%, 15%, and 20% bands to otherwise supported resident estimates, and retain the regular-tax comparison required by the IRS worksheet.
- Include the new inputs and calculation breakdown in review, scenario comparison, local worksheet files, and draft exports.
- Identify when regular tax is strictly lower in review and draft reports, keeping one comparable federal amount.
- Compare federal income tax in a single row when only one of two estimates uses preferential rates.
- Preserve the immutable published `@taxfront/core` 0.3.0 package; orchestration uses its ordinary-rate function without changing the package or WASM artifact.

## Scope

This change does not determine whether dividends or gains qualify, prepare Schedule D, support collectibles or section 1202/1250 gains, Form 2555, Form 8615, Schedule J, investment-interest adjustments, NIIT, AMT, credits, official PDFs, or filing. Official form population remains gated by #102.

