# Read-only TaxFront MCP
## Why
People need the same estimates in their assistant and the website, with explicit consent before sharing account totals.
## What Changes
Expose stateless Tax Core tools and a separately authorized, year-specific document inventory and income summary. Package a reusable TaxFront skill with optional assistant-led Accountant and Auditor stages. Keep the TY25 benchmark isolated.
## Impact
Firebase Hosting, Functions, a browser consent route and an MCP-specific signing secret. No filing spec, tax rule, upload, agent or document mutation changes.
