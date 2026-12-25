# Connect TaxFront

Use a client with MCP support. The skill provides guidance and does not install a server or authorize an account by itself.

## Local calculators

From a checkout containing the MCP changes, with Node 22.12+ and npm, run the following once. Use a clean checkout because npm ci replaces the package's installed dependencies.

```sh
npm ci --prefix functions --ignore-scripts
npm run build --prefix functions
codex mcp add taxfront -- node "$PWD/functions/lib/mcp/stdio.js"
```

Local stdio serves only the six calculators. No Firebase login or model key is required. The assistant still sees the inputs and results.

## Hosted calculators and account access

After deployment, use the following in Codex if you prefer the hosted calculators instead of stdio.

```sh
codex mcp add taxfront --url https://taxfront.io/mcp
```

Only for account data, add the protected server and complete browser consent. If adding the server already completed login, skip the login command.

```sh
codex mcp add taxfront-account --url https://taxfront.io/mcp/account
codex mcp login taxfront-account
```

In ChatGPT, use Add custom MCP server and the same HTTPS URL. Select OAuth for the account endpoint. Confirm the TaxFront account and the 15-minute permission in the browser. Account access requires a supported ChatGPT or Codex client. Other MCP clients can use the public calculators.

Start a fresh conversation if tools are missing. If discovery serves HTML or a 404, the endpoint is not available. Use local calculators and report that account access is unavailable.

## Try it

- “Use $taxfront to estimate ordinary federal tax for a single filer with $50,000 taxable income in 2025.”
- “Use $taxfront to list the types and processing status of my TaxFront uploads for 2025.”
- “Use $taxfront to summarize my 2025 income and withholding. Flag any gaps.”
- “Use $taxfront as Accountant and Auditor to check my 2025 estimate against the figures I provided.”
