# Guided standard deduction

The local browser worksheet includes an optional standard deduction calculator under **Enter my independently determined eligible deduction**. It accepts independently confirmed eligibility/dependency status, earned income for the IRS dependent worksheet, and applicable age/blindness boxes. Clicking **Use this deduction amount** copies the result into the existing entered deduction field; the published v0.3.0 Rust/WASM estimator processes that amount without changing its contract.

## Rule provenance

Year | Dependent floor | Earned-income addition | Married or qualifying surviving spouse, per box | Unmarried / head of household, per box
--- | ---: | ---: | ---: | ---:
2024 | $1,300 | $450 | $1,550 | $1,950
2025 | $1,350 | $450 | $1,600 | $2,000
2026 | $1,350 | $450 | $1,650 | $2,050
2027 | $1,400 | $500 | $1,700 | $2,100

Primary public sources: [Rev. Proc. 2023-34 §3.15](https://www.irs.gov/pub/irs-drop/rp-23-34.pdf), [Rev. Proc. 2024-40 §2.15](https://www.irs.gov/pub/irs-drop/rp-24-40.pdf), [Rev. Proc. 2025-32 §§3.01, 4.14](https://www.irs.gov/pub/irs-drop/rp-25-32.pdf), and [Rev. Proc. 2026-35](https://www.irs.gov/pub/irs-drop/rp-26-35.pdf). [IRS Publication 501, Table 8](https://www.irs.gov/publications/p501) explains the dependent calculation and qualifying age/blindness boxes. [IRS Topic 501](https://www.irs.gov/taxtopics/tc501) describes disqualifications. The regular filing-status base deduction comes from the existing SDK, including the 2025 adjustments.

## Scope and limitations

- For a filer who may be claimed as a dependent, cap the greater of the floor and confirmed earned income plus the published supplement at the regular base amount, then add qualifying age/blindness amounts.
- Married filing separately requires explicit confirmation that the spouse does not itemize. If the spouse itemizes or this is unknown, do not estimate; use an independently determined eligible deduction.
- The calculator supports spouse boxes only for joint tax returns. Special separate-return spouse eligibility, short tax years, nonresident/dual-status exceptions, itemized deductions, and the separate enhanced deduction for seniors are not computed. Confirm all facts independently; use the manual eligible deduction when the scope does not fit.
- This is a browser-local, integer-cent estimate, not filing advice or a Form 1040 calculation. No eligibility answers persist in worksheet files or are sent remotely. Only the applied amount is saved using the existing schema; recheck it when facts change. Changing the year or filing status clears the entered amount.
- The helper deliberately reuses TaxFront Core's base standard deduction and entered-amount input; no external dependency, copied implementation, or new SDK version is required.
