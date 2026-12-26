# Local TaxFront skill and optional draft storage

## Why

A worksheet review should work without an account, a hosted model or a TaxFront server. Users who choose to resume on another device need an explicit way to transfer their inputs.

## What Changes

- Replace the proposed hosted MCP with local stdio and an offline CLI using the website codecs and tax engine.
- Keep local file operations separate from account operations. Offer explicit save, open and delete per year in the signed-in worksheet.
- Store one strict input-only JSON draft per account and year. No automatic sync, document extraction, hosted agents or filing.

## Impact

The signed-in site uses a new authenticated worksheetDraft callable. Public routes and local tools have no dependency on it. Existing file versions remain valid.
