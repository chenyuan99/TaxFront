# Local TaxFront

Use Node 22.12+ and a clean checkout. The build uses frontend Vite, the shared worksheet and UsTaxes readers, the existing document aggregation code and the pinned Rust/WASM tax core.

```sh
npm ci --prefix frontend
npm ci --prefix mcp --ignore-scripts
npm test --prefix mcp
bash mcp/package.sh
```

Unzip dist/TaxFront-MCP.zip and run `bash TaxFront-MCP/install.sh` to register local stdio with Codex. The installer refuses to replace an existing skill or MCP entry. For another host, use dist/taxfront-skill.zip and register `node /absolute/path/to/taxfront/scripts/stdio.mjs`. No keys, HTTP server or sign-in required. The CLI works directly without Codex. See the [commands and import guide](../.agents/skills/taxfront/references/local.md).

Optional local document inventory and totals require starting stdio with `--documents /absolute/path/to/snapshot.json`. Provide a local getTaxDocuments response with a documents array of 1–100 rows for one user, up to 1 MiB. No remote fetching or automatic file discovery. Restart to change snapshots. Missing, duplicate or stale entries can distort totals. Never share raw files with a model.

## Account handoff

The public worksheet remains independent of Firebase. After signing in, open the dashboard worksheet. Open a TaxFront draft or explicitly transfer a supported UsTaxes year. Review the exact input-only copy before confirming Save to TaxFront. There is no autosave. Open and delete are explicit. No account operation is exposed over MCP.

The worksheetDraft callable checks the session and selected year, validates the same worksheet contract and stores a canonical JSON string under users/{uid}/worksheetDrafts/{year}. Deploy the callable before the web UI and verify Firestore rules deny direct client access to this subcollection. Account copies persist until deleted or replaced. Local reset and logout do not delete them.

Offline calculations incur no TaxFront hosting, function, database or model usage. A hosted assistant may receive prompts and tool outputs and charge for them. A confirmed account save uses one callable invocation and one Firestore write. Opening or deleting uses one invocation and one read or delete respectively, plus normal site, authentication and storage costs.
