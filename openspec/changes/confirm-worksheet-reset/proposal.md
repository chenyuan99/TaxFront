# Confirm before clearing the local worksheet

## Why

Starting over previously discarded unsaved in-memory financial inputs immediately and was offered only from Review. Users need a safe, deliberate way to clear private data at any stage.

## What changes

Expose Start over during edits and review, and from the introduction when a draft remains. Display an inline warning and explicit Cancel/Clear worksheet controls, with focus on Cancel. Reset only on confirmation.

## Impact

- Affected spec: tax-filing
- Affected code: frontend local worksheet workflow and regression tests.
- Tracking: #116
