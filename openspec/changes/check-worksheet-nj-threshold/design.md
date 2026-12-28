# Reuse the calculator's resident check

The [2024](https://www.nj.gov/treasury/taxation/pdf/other_forms/tgi-ee/2024/1040i.pdf) and [2025](https://www.nj.gov/treasury/taxation/pdf/other_forms/tgi-ee/2025/1040i.pdf) NJ-1040 instructions cover filing status on page 6, line 29 on pages 20 and 23, and rate schedules on page 63. The user supplies status and amounts independently. This estimate does not determine residency, filing obligations, credits or final tax table amounts.

Reuse the calculator controls, validation and pinned WASM schedule. Clear state amounts when scope changes. Keep NJ outside the federal payment comparison and report the method even when reviewed inputs are omitted. A synthetic 2025 case uses the [IRS ordinary single schedule](https://www.irs.gov/irb/2024-45_IRB) at $50,000, where accidentally substituting a joint status would change federal tax.

## Draft compatibility

Write strict v3 only for a selected NJ resident status. Store the NJ filing status and line 29 alongside the existing taxable amount. Preserve blanks for unfinished steps and reject hidden or inconsistent line 42 values. Older readers will reject v3 safely. Use the same codec in the frontend, account draft function and offline CLI. Keep v1 and v2 input readable and v2 output for all other drafts. Eligibility confirmations and calculated values stay out of files. Deployment of the updated account reader is needed before saving v3 to an account.

## Adoption

Use original synthetic data and the existing Apache-2.0 @taxfront/core 0.3.0. [UsTaxes](https://github.com/ustaxes/UsTaxes/blob/064aff3f286d7b7bb40ef7a8d089593124f3e2f1/LICENSE) and [PolicyEngine US](https://github.com/PolicyEngine/policyengine-us/blob/ae5357c9b3437f4752a57e216d3f1a16819d26cf/LICENSE) provide AGPL-3.0 workflow and state references. [Filed OpenTax](https://github.com/filedcom/opentax/tree/7c6375ae92c8295d026aae39010152d048f2ed8d) offers AGPL-3.0 and commercial terms for federal calculations. [Tax-Calculator](https://github.com/PSLmodels/Tax-Calculator/blob/2361a7c7f1f1021fa334a104b43f6c8ebb6ce0e5/LICENSE) provides CC0 federal reference material outside this state rule. Retain [PDF Oxide](https://github.com/yfedoseev/pdf_oxide/blob/7c562c35e108efa33f80b91904c47da83fb12dd0/NOTICE) (MIT or Apache-2.0) for local draft generation. Official form population remains gated by #102.
