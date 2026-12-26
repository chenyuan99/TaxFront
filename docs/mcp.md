# Local TaxFront

Use Node 22.12+ and a clean checkout. The build uses frontend Vite, the shared worksheet and UsTaxes readers, the existing document aggregation code and the pinned Rust/WASM tax core.

```sh
npm ci --prefix frontend
npm ci --prefix mcp --ignore-scripts
npm test --prefix mcp
bash mcp/package.sh
```

Unzip dist/TaxFront-MCP.zip and run `bash TaxFront-MCP/install.sh` to register local stdio with Codex. The installer refuses to replace an existing skill or MCP entry. For another host, use dist/taxfront-skill.zip and register `node /absolute/path/to/taxfront/scripts/stdio.mjs`. No keys, HTTP server or sign-in required. The CLI works directly without Codex. See the [commands and import guide](https://github.com/chenyuan99/TaxFront/blob/main/.agents/skills/taxfront/references/local.md).

Optional local document inventory and totals require starting stdio with `--documents /absolute/path/to/snapshot.json`. Provide a local getTaxDocuments response with a documents array of 1–100 rows for one user, up to 1 MiB. No remote fetching or automatic file discovery. Restart to change snapshots. Missing, duplicate or stale entries can distort totals. Never share raw files with a model.

## Account handoff

The public worksheet remains independent of Firebase. After signing in, open the dashboard worksheet. Open a TaxFront draft or explicitly transfer a supported UsTaxes year. Review the exact input-only copy before confirming Save to TaxFront. There is no autosave. Open and delete are explicit. No account operation is exposed over MCP.

The worksheetDraft callable checks the session and selected year, validates the same worksheet contract and stores a canonical JSON string under users/{uid}/worksheetDrafts/{year}. Deploy the callable before the web UI and verify Firestore rules deny direct client access to this subcollection. Account copies persist until deleted or replaced. Local reset and logout do not delete them.

Offline calculations incur no TaxFront hosting, function, database or model usage. A hosted assistant may receive prompts and tool outputs and charge for them. A confirmed account save uses one callable invocation and one Firestore write. Opening or deleting uses one invocation and one read or delete respectively, plus normal site, authentication and storage costs.

## Publish to ClawHub

The Publish TaxFront skill workflow checks relevant pull requests. It builds both offline ZIPs, stages just the taxfront skill, installs the staged dependencies outside the checkout and runs the local tool suite against each distribution. The Actions artifact contains both ZIPs, SHA256SUMS and a preview of the ten registry files. It expires after 14 days.

1. After merge, open Actions → Publish TaxFront skill → Run workflow on main. Leave Publish unchecked to test without credentials. Inspect the artifact and verify the checksums with `shasum -a 256 -c SHA256SUMS`.
2. Verify the ClawHub publishing account and availability or ownership of the taxfront slug. Store its publishing token in the TaxFront repository's Actions secret `CLAWHUB_TOKEN`. Never commit it.
3. Check the version in `mcp/skill-version.txt`. Run the workflow on main with Publish checked for a reviewed release. Check the registry review status before announcing availability. Published versions are immutable.
4. Optionally set the Actions repository variable `TAXFRONT_AUTO_PUBLISH` to `true`. A change to the version file merged into main will then publish automatically after validation. Leave it unset for manual releases. Bump the version for each new release.

After the registry approves the release, install with `clawhub skill install taxfront`. In the installed taxfront directory, run `(cd scripts && npm ci --ignore-scripts --no-audit --no-fund)` once per version. For Codex, register the stdio entry point with `codex mcp add taxfront -- node "$PWD/scripts/stdio.mjs"`. Keep the installed directory in place. No publishing token is needed for local use.

ClawHub distributes text files. The one-time npm step restores WASM and the MCP dependencies from the runtime lockfile. Use the standalone ZIP to avoid that step. The publisher has a separate lockfile under .github/clawhub and is never shipped. The registry receives only the selected skill files, license, built JavaScript and runtime manifests.
