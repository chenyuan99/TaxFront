## Context

See the [2024 form](https://www.nj.gov/treasury/taxation/pdf/other_forms/tgi-ee/2024/1040.pdf) and [instructions](https://www.nj.gov/treasury/taxation/pdf/other_forms/tgi-ee/2024/1040i.pdf), and the [2025 form](https://www.nj.gov/treasury/taxation/pdf/other_forms/tgi-ee/2025/1040.pdf) and [instructions](https://www.nj.gov/treasury/taxation/pdf/other_forms/tgi-ee/2025/1040i.pdf). Both years use lines 29–42, Worksheet H and Schedule NJ-COJ.

## Goals and non-goals

Help full-year residents reconcile state amounts without collecting personal details. Users supply eligible totals and make the property tax election themselves. Exclude part-year rules, exemption and deduction eligibility, credit comparisons and filing outputs.

## Decisions

- Share a transient editor under the existing resident threshold check. Key it by year, NJ status and gross input. Closing discards the breakdown. Only an explicit transfer changes the existing editable field and invalidates a prior estimate.
- Retain the entered text for NJ gross and taxable income until it passes the same grouping check as the deductions. Accept plain digits or a leading group of one to three digits followed by three-digit groups. Use a period for cents. Apply automatic grouping only for display outside the active field, so typing a fifth digit cannot invalidate an automatically inserted separator. Focus changes must preserve the preview and any previously calculated result. Keep the existing draft grammar.
- Use integer cents. Add line 30 (from 13) and lines 31–37c for line 38. Subtract 38 from 29 for 39, then subtract the elected deduction on 41 for 42. Show the intermediate difference and floor the final estimate at zero for the nonnegative rate engine. This floor is an estimate convention.
- Reject line 41 over $15,000. For positive amounts on separate returns ask whether the couple maintained the same main home. In that case enforce $7,500. Enter zero for the credit or no deduction.
- Preserve the pinned @taxfront/core 0.3.0 schedule. Below $100,000 the official line 43 tax table can differ. Keep #102 and all file boundaries unchanged.

## Alternatives and provenance

Reviewed [ustaxes/UsTaxes](https://github.com/ustaxes/UsTaxes/tree/0eec8db8fe1d369110c6b7e1697c74a6d34329b1) (federal forms), [PolicyEngine/policyengine-us](https://github.com/PolicyEngine/policyengine-us/tree/d74abc3afc5e5a9f62bddeba6092c5776d11b34b) (state rules) and [filedcom/opentax](https://github.com/filedcom/opentax/tree/7c6375ae92c8295d026aae39010152d048f2ed8d) (federal engine, separate commercial terms) as AGPL-3.0 references only. [PSLmodels/Tax-Calculator](https://github.com/PSLmodels/Tax-Calculator/tree/2361a7c7f1f1021fa334a104b43f6c8ebb6ce0e5) is CC0-1.0 but its federal fixtures do not cover this state worksheet. [yfedoseev/pdf_oxide](https://github.com/yfedoseev/pdf_oxide/tree/7c562c35e108efa33f80b91904c47da83fb12dd0) (MIT OR Apache-2.0) remains for draft export. No upstream implementation or fixtures imported. Synthetic cases follow the two state sources above.

## Risks and mitigations

Manual amounts can include ineligible deductions. Label each source and separate the property election from the other total. Keep the direct-entry alternative and limit the helper to the two verified years even if future threshold support expands.

## Editing and reviewing NJ income

On focus, map both ends of the current selection from the displayed text to the editable digits by removing the commas preceding each endpoint. Restore the range and direction after React renders the ungrouped amount. This applies to valid grouped values from typing, Apply and draft restore. Keep malformed input intact. Focus alone must leave worksheet state and results untouched.

Use the completed calculator estimate's taxable cents for the line 42 note. Keep the provisional result local until Apply. Leave saved inputs and opt-in worksheet report disclosure rules intact. Identify validation failures by field so a translated or revised message cannot break the accessible description. Announce only a problem or the final preview amount, leaving the intermediate rows available for reading.
