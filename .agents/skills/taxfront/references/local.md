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

Export reads strict v1/v2 TaxFront worksheets and writes a new v2 input-only file. Review returns cent values as exact decimal strings. Exit 2 indicates missing confirmations. Only after verifying the relevant facts, append the needed flags. `--confirm-blanks-zero` treats unfilled optional amounts as zero. `--confirm-standard` confirms the base deduction and selects it if no deduction was chosen. `--confirm-preferential` confirms the limited preferential-income scope shown in the website worksheet. None of these flags are saved. Exit 1 means a file, input or command failed validation.

## Local stdio

- base_deduction, ordinary_tax and nj_income_tax use taxYear and filingStatus. The latter two use taxableIncomeCents for the relevant jurisdiction.
- self_employment uses taxYear, netProfitCents and coveredWagesCents for one person.
- estimate_federal_return and compare_tax_scenarios use ordinary income only. Compare proposed minus baseline. Use worksheet review for supported preferential income.
- create_worksheet uses year, filingStatus and optional worksheet fields. Amounts are decimal dollars as strings. Save only the returned object.
- Optional get_tax_summary and list_tax_documents require a user-bound local snapshot at launch. No tool accepts a path or account ID. Never interpret missing totals as proof of zero income.

## Optional account copy

Keep the unencrypted JSON private. For a local-only import use /start → Open worksheet file. For account storage, sign in to TaxFront first, open the dashboard worksheet, choose the file, review the year and inputs, choose Save to TaxFront and confirm. This replaces only the selected year's account copy. Open or delete a saved copy from the signed-in worksheet introduction. The original file stays on the device.
