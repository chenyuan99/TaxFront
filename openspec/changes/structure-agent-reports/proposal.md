# Validate dashboard agent reports

## Why

Dashboard consumers currently receive prose alone, so automated review cannot
reliably isolate findings, follow-up actions or the server's checklist.

## What changes

Request and validate one shared report shape in both authenticated agents.
Render readable text from those same fields and return structured data alongside
the existing text. Keep the deterministic cross-form checklist separate from
model-generated findings. Reject malformed results without exposing provider data.

## Impact

This affects the Accountant, Auditor and combined dashboard callables. It
preserves existing text consumers, model selection, tool limits, independent
execution and the evaluation baseline. Schema validity does not establish
the accuracy of a model claim.
