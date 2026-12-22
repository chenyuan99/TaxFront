# Refine auditor review evidence

## Why

False-positive filing findings and ambiguous review scores undermine document review. Issues #121, #123 and #122 correct the Schedule B threshold, reduce W-2 extraction false positives, and validate the structured scoring inputs.

## What Changes

- Apply the separate Schedule B threshold checks to extracted interest and ordinary-dividend evidence.
- Recognize valid W-2 zero amounts and legacy field aliases; treat repeated employer identifiers as review items.
- Reject malformed document and findings JSON, preserve the existing score result shape, and distinguish local review priority from IRS audit likelihood.
- Keep the existing 2024 federal scope explicit; no expansion to other filing years or official form generation.

## Impact

Affected capability: tax-filing. Functions auditor tool, prompt, regression tests and non-deploying Functions CI. No Rust core, npm release, new runtime dependency, data migration or deployment.

## IRS review references

Add dated Audit Techniques Guide references to the Auditor system context.
Use them to suggest evidence checks only, with no changes to scores, tools,
filing years or the Accountant. A merge of the prompt triggers Functions deployment.
