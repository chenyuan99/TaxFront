## Context

The existing dashboard runs both agents on saved documents. A separate signed-in route can unmount that dashboard and hide chat while handling sensitive local input.

## Goals / Non-Goals

Keep the file, original text, money and alias key in browser memory. Keep standard review and draft PDF export unchanged. This is pseudonymization, with no guarantee of anonymity or correct tax advice.

## Decisions

- Read up to three local PDF pages as images using a bundled PDFium WASM worker. The existing PDF Oxide exporter rendered standard Helvetica as solid boxes on the synthetic input, so input rendering needs font fallback. Never forward an embedded text layer, URL or filename to the model. Limit files to 10 MB.
- Ask Nano for structured entities and a question. Assign distinct random aliases locally, reject ambiguous roles and check the proposed question against the same restricted vocabulary on the client and server.
- Send only on explicit approval. The authenticated callable has no tools. Return plain text and checks. Restore exact aliases only on request and compute differences from locally parsed cents.

## Risks / Trade-offs

The vocabulary can reject legitimate questions and common words can still be names. Reviewers must check the preview for clues and meaning. The browser can require a large download. Auth and connection metadata are visible to Firebase. A failed request may already have reached the provider, so no automatic retries occur.
