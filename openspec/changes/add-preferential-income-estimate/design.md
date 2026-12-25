# Design

## Calculation boundary

Use the published `@taxfront/core` 0.3.0 SDK unchanged for ordinary income, Schedule SE, deductions, and the ordinary-rate calculation. Add confirmed qualified dividends and eligible net capital gain to adjusted gross income in browser orchestration. Apply the IRS Qualified Dividends and Capital Gain Tax Worksheet stacking order: ordinary taxable income first, then the 0%, 15%, and 20% bands, and select the smaller of that result or regular tax on all taxable income. Integer cents are rounded half up for each percentage line, matching TaxFront's existing exact-cent estimate convention rather than the IRS Tax Table.

The eligible gain input is limited to the amount that can use the Qualified Dividends and Capital Gain Tax Worksheet. The user must exclude collectibles, section 1202 gain, unrecaptured section 1250 gain, amounts requiring the Schedule D Tax Worksheet, and foreign-earned-income or child-tax computations. The helper never infers eligibility.

Year-specific thresholds come from IRS Rev. Proc. 2023-34 section 3.03 (2024), Rev. Proc. 2024-40 section 2.03 (2025), Rev. Proc. 2025-32 section 4.03 (2026), and Rev. Proc. 2026-35 section 3.03 (2027). The worksheet order and regular-tax cap follow the 2025 Instructions for Form 1040, Qualified Dividends and Capital Gain Tax Worksheet, lines 1–25.

## Identifying the lower tax

Keep the strict comparison of line 24 with line 23 beside the existing minimum calculation. Carry its outcome to the shared review and draft report rows. If regular tax is strictly lower, identify that choice alongside the final federal amount. Preserve the existing label for a tie. Band rows describe income allocation and never add tax to the selected amount.

For a synthetic 2026 single filer with $50,000 in wages, $100 in qualified dividends and a zero entered deduction, the [ordinary schedule and capital gain thresholds](https://www.irs.gov/pub/irs-drop/rp-25-32.pdf#page=11) give $5,752 plus $12 at ordinary rates versus $5,752 plus $15 using the bands. The estimate selects $5,764. Use the same federal component for comparisons across all three labels and for payments.

Check both cutoffs for every supported year and filing status against independent IRS table values through the published WASM worksheet. Use a deduction that absorbs part of the eligible income and leave five cents above the upper threshold.

## Comparing estimates across rate methods

The [2025 Form 1040 instructions, page 38](https://www.irs.gov/pub/irs-prior/i1040gi--2025.pdf#page=38) carry the result of the Qualified Dividends and Capital Gain Tax Worksheet to line 16 for the supported cases. Both methods produce the same federal income tax component. The review labels describe how each amount was calculated, so matching only on those labels loses the difference when the method changes.

Pair those amounts under **Federal income tax** for a mixed comparison. Use the existing integer cents and preserve the original labels for two calculations using the same method. Keep the pinned snapshot and summary rows intact for reuse and export. A missing rate band stays absent. A difference in NJ coverage suppresses only the combined difference among shared results.

## Compatibility and persistence

The [2025 Form 1040 instructions, page 38](https://www.irs.gov/pub/irs-prior/i1040gi--2025.pdf#page=38) use separate dividend and gain entries on worksheet lines 2 and 3. TaxFront ties its scope confirmation to both entries, even when their sum stays constant. Clear the checkbox in the same draft update as a change to either formatted input. Preserve it across navigation and unrelated edits such as wages. The existing income validator gates positive amounts. This confirmation is a TaxFront safeguard and does not establish tax eligibility.

The file reader validates each saved amount using the fields allowed by that version. Only net business profit can be negative. The income step checks confirmation again after import, including when only one preferential amount is positive. A zero amount does not require confirmation.

Worksheet-file version 2 adds the two monetary inputs. The reader keeps strict exact-key validation and continues accepting version 1 by supplying blank preferential inputs. Version 2 exports contain inputs only; calculations, progress, and eligibility assertions remain excluded. Existing draft PDF and text report composition consumes the shared review rows. PDF Oxide remains pinned to 0.3.77 for draft reports only; official AcroForm mapping remains blocked by #102.

## Upstream review and provenance

- [UsTaxes](https://github.com/ustaxes/UsTaxes) is AGPL-3.0. Its year-specific qualified-dividend worksheet structure is a reference only; no code or fixtures are copied.
- [PolicyEngine US](https://github.com/PolicyEngine/policyengine-us) is AGPL-3.0. Its adjusted-net-capital-gain and regular-tax-cap concepts are references only; no code is copied.
- [Filed OpenTax](https://github.com/filedcom/opentax) is dual AGPL-3.0/commercial. Its benchmark cases are not copied.
- [PSLmodels/Tax-Calculator](https://github.com/PSLmodels/Tax-Calculator) is CC0-1.0 and remains the preferred independent synthetic oracle. No upstream implementation is embedded; this change uses official IRS rules and local synthetic fixtures.
- [PDF Oxide](https://github.com/yfedoseev/pdf_oxide) is MIT OR Apache-2.0 and remains an unchanged draft-report dependency.

