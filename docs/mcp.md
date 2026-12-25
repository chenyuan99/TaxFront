# TaxFront MCP

Install the [TaxFront skill](../.agents/skills/taxfront/SKILL.md) with its entire directory in a client's skills folder. The [connection guide](../.agents/skills/taxfront/references/connect.md) includes local and hosted commands. To package it from the repository root, run `(cd .agents/skills && zip -r ../../taxfront-skill.zip taxfront)`.

## Optional review

Ask “Use $taxfront as Accountant and Auditor to prepare and double-check this estimate.” The [review workflow](../.agents/skills/taxfront/references/review.md) runs in the current assistant. It checks the original figures against the draft, resolves supported differences and identifies shared-model self-review. It uses the same eight tools and does not expose runAccountant, runAuditor or runFullAnalysis.

## Release checklist

1. Use Node 22.12+ and the Functions lockfile. Run `npm ci --ignore-scripts`, `npm run build` and `npm test` in functions. The benchmark keeps its own TY25 tool names, inputs and protocol.
2. Before merging, provision a dedicated, randomly generated 32-byte key encoded in base64 as Firebase Functions secret `TAXFRONT_MCP_KEY`. Use Secret Manager in the target project. Never put the key in the repository or frontend. Rotation invalidates existing grants after redeploy. Missing provisioning blocks deployment.
3. Deny client reads and writes for `_mcpUsedCodes` in the live Firestore rules. Enable TTL on `expiresAt`. These are random, single-use redemption markers with no user data. Access checks enforce expiry independently of TTL. Verify that unrelated client rules cannot delete markers. No rules file is deployed by this project.
4. Verify Hosting sends the six exact protocol paths to taxfrontMcp before the SPA fallback and serves /connect-mcp through the SPA. Use a separate project with an isolated test host and corresponding origin configuration for staging. The public origin is pinned to https://taxfront.io. Exercise discovery, PKCE, replay refusal, disabled accounts and two synthetic users before release. Check that production log capture excludes bodies, callback query strings and authorization headers. Configure request quotas at ingress. The function bounds payload, time and instances but does not provide per-user quotas.

## Access model

- POST /mcp is stateless and exposes six Tax Core calculators. POST /mcp/account adds get_tax_summary and list_tax_documents. Credentials only travel in authorization headers for protected calls. The user must consent to share aggregate amounts and metadata across years. No filenames, document IDs, OCR text, storage links, profiles or agent tools are returned.
- The client discovers /.well-known/oauth-protected-resource/mcp/account and /.well-known/oauth-authorization-server. Only pinned ChatGPT web and Codex client metadata identifiers and matching redirect destinations are supported. No arbitrary metadata URLs are fetched. The browser submits approval to /mcp/approve using its first-party Firebase session. The client exchanges a 60-second code at /mcp/token with S256 PKCE. Access expires after 15 minutes with no refresh token. Firebase session revocation or account disabling blocks further reads. Simply closing the page does not revoke a grant.
- Do not pass Firebase tokens to an MCP client. Site sign-in and consent happen in the browser. The server derives ownership from the grant and rechecks the Firebase user on each protected request. The calculator engine, account projections and consent flow use no AI inference.
