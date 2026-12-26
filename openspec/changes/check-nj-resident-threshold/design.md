# NJ-1040 resident check

## Authority and scope

The [2024 instructions](https://www.nj.gov/treasury/taxation/pdf/other_forms/tgi-ee/2024/1040i.pdf) and [2025 instructions](https://www.nj.gov/treasury/taxation/pdf/other_forms/tgi-ee/2025/1040i.pdf) cover status on page 6, line 29 on pages 20 and 23, and rate schedules on page 63. The check accepts the user's independently determined line amounts in cents. Civil union partners can have a different NJ status. TaxFront makes no status or residency determination.

A full-year resident at or below the inclusive line 29 threshold skips lines 30 through 50. Show zero ordinary NJ tax without a line 42 denominator. Explain when filing can still be needed for withholding, payments or credits. Above the threshold, require a separate nonnegative line 42 amount no larger than line 29. Delegate the schedule calculation to the pinned browser WASM using the NJ status. Federal inputs and Schedule SE stay independent.

## State and boundaries

Keep the optional status and gross amount in component memory. Treat a missing status selection as the existing schedule-only mode and disclose its limitations. Clear dependent inputs on changes of scope and prevent stale line 42 values from returning after a threshold crossing. Limit this mode to verified years. Do not infer rules from later-year schedules, alter saved files or populate official forms (#102).

## Adoption review

Use original code and synthetic cases derived from NJ instructions. [UsTaxes](https://github.com/ustaxes/UsTaxes/blob/46b7e0ca45dc8176c9606df15686db6bc30929f2/LICENSE) and [PolicyEngine US](https://github.com/PolicyEngine/policyengine-us/blob/0538cabc09937a1b6338ba54b81ecfb87e327bc0/LICENSE) are AGPL-3.0 references for filing workflows and state computations. [Filed OpenTax](https://github.com/filedcom/opentax/tree/7c6375ae92c8295d026aae39010152d048f2ed8d) offers AGPL-3.0 and commercial terms for a federal engine. [Tax-Calculator](https://github.com/PSLmodels/Tax-Calculator/blob/2361a7c7f1f1021fa334a104b43f6c8ebb6ce0e5/LICENSE) offers CC0 federal reference cases, outside this state rule. [PDF Oxide](https://github.com/yfedoseev/pdf_oxide/blob/7c562c35e108efa33f80b91904c47da83fb12dd0/NOTICE) offers MIT or Apache-2.0 licensing for PDF processing. This change needs only the existing Apache-2.0 TaxFront Core 0.3.0 browser SDK.
