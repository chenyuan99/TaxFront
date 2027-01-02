# Offline operation

The packaged skill includes scripts/cli.mjs, scripts/stdio.mjs, the WASM engine and dependencies. In a source checkout see docs/mcp.md and use mcp/dist instead of scripts. Use Node 22.12 or newer. Resolve paths relative to the installed skill. Pass paths as individual arguments, never interpolate untrusted text into shell commands.

## ClawHub setup

For a ClawHub install, run `(cd scripts && npm ci --ignore-scripts --no-audit --no-fund)` once from this skill directory. This downloads the locked engine and MCP dependencies from npm. Run it again after updates. The standalone ZIP already includes those dependencies. Do not run installation commands during a tax review.

To register the tools with Codex, run `codex mcp add taxfront -- node "$PWD/scripts/stdio.mjs"` from this directory, then start a fresh session. Other MCP clients can launch Node with the absolute path to scripts/stdio.mjs. The terminal commands work without MCP registration.

## Terminal without an AI provider

```sh
node scripts/cli.mjs preview source.json
node scripts/cli.mjs convert source.json draft.json --year 2025 --confirm
node scripts/cli.mjs export draft.json copy.json
node scripts/cli.mjs review draft.json
```

Preview shows years, counts and exclusions. Convert only after explicit selection and approval. A supported year and known status are required. All years are validated. Keep the original for lossless recovery. Check exclusions and missing inputs before review.

Export accepts strict TaxFront drafts v1 through v4. It writes a new input-only file in v4 when an applied federal overpayment is entered (including explicit zero), v3 for an NJ resident check without that entry, or v2 otherwise. Earlier drafts open with the applied amount blank.

For an enabled federal comparison, confirm separate decimal dollar strings for `federalWithholding`, direct `estimatedPayments` and `appliedOverpayment`. The last field is the filer's share credited from the preceding federal return toward this year's estimated tax. Exclude refunds and state amounts. Never add this amount again to a combined Form 1040 line 26 total.

Review returns cent values as exact decimal strings. Exit 2 indicates missing confirmations. Only after verifying the relevant facts, append the needed flags. `--confirm-blanks-zero` treats unfilled optional amounts as zero. `--confirm-standard` confirms the base deduction and selects it if no deduction was chosen. `--confirm-preferential` confirms the limited preferential-income scope shown in the website worksheet. None of these flags are saved. Exit 1 means a file, input or command failed validation.

## Local stdio

- base_deduction, ordinary_tax and nj_income_tax use taxYear and filingStatus. The latter two use taxableIncomeCents for the relevant jurisdiction.
- self_employment uses taxYear, signed netProfitCents and nonnegative coveredWagesCents for one person. Preserve a confirmed loss in the federal estimate even when SE tax is zero.
- estimate_federal_return and compare_tax_scenarios use ordinary income only. Compare proposed minus baseline. Use worksheet review for supported preferential income.
- create_worksheet uses year, filingStatus and optional worksheet fields. Amounts are decimal dollars as strings. Save only the returned object.
- Optional get_tax_summary and list_tax_documents require a user-bound local snapshot at launch. No tool accepts a path or account ID. Never interpret missing totals as proof of zero income.

## Optional account copy

Keep the unencrypted JSON private. For a local-only import use /start → Open worksheet file. For account storage, sign in to TaxFront first, open the dashboard worksheet, choose the file, review the year and inputs, choose Save to TaxFront and confirm. This replaces only the selected year's account copy. Open or delete a saved copy from the signed-in worksheet introduction. The original file stays on the device.

## Form checks

All monetary inputs here are whole dollars expressed in integer cents. Confirm year, status and scope first. The tools do not determine eligibility or complete a return.

- `federal_line_16` accepts taxYear 2024 or 2025, filingStatus, taxableIncomeCents below 10,000,000 and a method object. Select `{"kind":"ordinary_table"}` only when the Tax Table applies directly. The separate `ordinary_tax` and `estimate_federal_return` tools use the rate schedule.
- For the Qualified Dividends and Capital Gain Tax Worksheet with Schedule D, set method.kind to `qualified_dividends_and_capital_gain` and supply qualifiedDividendsCents, scheduleDLine15Cents and scheduleDLine16Cents inside method. Verify lines 15 (net long-term) and 16 (combined) after adjustments and carryovers. The tool uses the smaller gain floored at zero. Confirm any zeros. Check holding dates, inherited assets and special rules before assigning term. Do not use this method for the Schedule D Tax Worksheet, unrecaptured section 1250 gains, collectibles, special rates, foreign earned income computations or other line 16 adjustments.
- `ny_table_tax` checks 2025 full-year IT-201 line 39 using the [New York State tax table](https://www.tax.ny.gov/pit/file/tax-tables/it201i-2025.htm). Use taxYear, filingStatus, nyAgiCents (line 33 at most $107,650), and taxableIncomeCents (line 38 below $65,000). Check city tax, credits and payments separately.
- `ny_household_credit` supports full-year 2025 IT-201 tables 1 and 2. Supply taxYear, filingStatus, federalAgiCents from line 19 adjusted for code A6 if applicable, itemC (boolean) and dependents from item H. The tool adds the filer and joint spouse where applicable. Married filing separately needs table 3 and both returns. Check lines 41 and 42 independently.
- For Virginia Form 760, separately verify Section A filers and dependents and Section B age and blindness eligibility for each filer. Check prior-year forms for missing evidence, then confirm current-year eligibility. Reconcile exemptions through taxable income, tax, reductions and settlement. The skill has no Virginia tax calculator.

Official references for independent verification include the [2024 IRS tables](https://www.irs.gov/pub/irs-prior/i1040tt--2024.pdf), [2025 IRS tables](https://www.irs.gov/pub/irs-prior/p1040--2025.pdf), [2024 Form 1040 instructions](https://www.irs.gov/pub/irs-prior/i1040gi--2024.pdf), [2025 Form 1040 instructions](https://www.irs.gov/pub/irs-prior/i1040gi--2025.pdf), [Schedule D instructions](https://www.irs.gov/pub/irs-prior/i1040sd--2024.pdf), [IT-201 instructions](https://www.tax.ny.gov/forms/html-instructions/2025/it/it201i-2025.htm) and [Virginia 760 instructions](https://www.tax.virginia.gov/sites/default/files/vatax-pdf/2025-760-instructions.pdf). Offline tools do not fetch these links.
