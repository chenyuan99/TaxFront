# Compare review strategies on paired TY25 returns

## Why

A second opinion may improve a draft or damage a correct one. Comparing
independent verification to review of the same draft controls for extra
generation steps. Empty generations also affect usable return rates.

## What changes

Add an evaluation-only Inspect AI runner with four paired outputs, shared
inputs and the pinned line grader. Include a fully offline demonstration,
redacted failure diagnostics and separate per-condition and experiment costs.

## Impact

No dashboard changes, additional credentials, production data access or
automatic inference. The existing standalone control and SEE runs are separate.

## User-run Codex alternative

Let a user run each benchmark stage with their own Codex CLI. Require explicit
selection of an installed Ollama model or ChatGPT sign-in. No API-key billing
fallback. Offer the three calculators over a local stdio MCP server, available
to the assisted reviewer only during the controlled comparison. The CLI uses
layout-preserving PDF text. Record it as a separate experiment.

Grade reviewer proposals separately so Manager changes cannot be mistaken for self-corrections. Reuse the same generations.

## Mandatory calculator checks

The first Codex comparison recorded no voluntary calculator calls. Require
the harness to check D's second proposal locally before reconciliation.
Keep the earlier access-only protocol available for replication. Distinguish
the evidence supplied by the harness from voluntary model tool use.

## Isolate Manager decisions

A correct independent proposal can be lost during reconciliation. Add a
separate opt-in Codex experiment that holds the two proposals fixed while
varying Manager instructions and presentation order. Keep the four original
strategies, live dashboard and calculator protocols unchanged.
