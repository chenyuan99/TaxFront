## Context

The worksheet, offline tools and account draft boundary share worksheetFile.ts. Formatting input before validation destroys the evidence needed to distinguish grouped thousands from misplaced decimal separators. The error affects both the Rust estimate and the local comparison for preferential income.

## Decisions

Use the draft parser for both interactive and saved amounts. Retain the field-specific blank rules and permit a sign only for net self-employment losses. Keep cents as integers. Entered text belongs to the worksheet. Formatting belongs to the input display. Only remove verified grouping on focus, mapping both selection endpoints and direction as in TaxFront #231. A focus change alone must not alter a restored amount or clear an eligibility confirmation.

The [2024](https://www.irs.gov/pub/irs-prior/f1040--2024.pdf) and [2025](https://www.irs.gov/pub/irs-prior/f1040--2025.pdf) Forms 1040 distinguish federal withholding on line 25 from estimated payments on line 26. The comparison covers only current-year amounts and excludes prior-year applications. The [2025 instructions, page 23](https://www.irs.gov/pub/irs-prior/i1040gi--2025.pdf#page=23) describe decimal points and adding amounts with cents. The dependent example follows [2025 Publication 501, page 24](https://www.irs.gov/pub/irs-prior/p501--2025.pdf#page=24). For an eligible single dependent with $2,000 of earned income and no age or blindness additions, $2,000 plus $450 exceeds the $1,350 floor and falls below the $15,750 cap. Grouping is a TaxFront input convention. Keep estimate and rounding policy intact.

## Alternatives and provenance

Rejecting every comma would invalidate supported grouped drafts. Reformatting on each keystroke can move the caret and turn a misplaced comma into a different amount. Reuse the existing browser code and synthetic fixtures.

Reviewed [UsTaxes](https://github.com/ustaxes/UsTaxes/tree/ed7c5057b5089939841ce285552c7951af346c38), [PolicyEngine US](https://github.com/PolicyEngine/policyengine-us/tree/e036b1c86fb5cf336c3f3e8dc21153bbb86d1fae) and [Filed OpenTax](https://github.com/filedcom/opentax/tree/7c6375ae92c8295d026aae39010152d048f2ed8d) for input and calculation approaches as AGPL-3.0 references only. Filed offers separate commercial terms. [Tax-Calculator](https://github.com/PSLmodels/Tax-Calculator/tree/5feb8f9edc47c4623cdbbd8d4d0a3a7d36c24e6c) provides CC0-1.0 federal examples. The failure precedes calculation, so browser events and draft round trips supply the regression cases. [PDF Oxide](https://github.com/yfedoseev/pdf_oxide/tree/830f0e36f0e69e3cd7c7c844b2e0e2c4ba8aedde) (MIT OR Apache-2.0) stays on the draft export path. No external code or fixtures imported.

## Risks

A grouped restored amount needs a stable selection when the user tabs back. Check actual browser navigation and save the edited result. Keep draft validation self-contained for the Functions schema copy.
