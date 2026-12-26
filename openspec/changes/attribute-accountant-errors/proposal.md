# Attribute Accountant benchmark errors

## Why

A single wrong input can change several lines on a return. Counting each mismatch
as a separate calculation failure makes it difficult to choose the next fix.

## What Changes

- Explain strict misses with redacted, line-level evidence and distinguish
  formula violations from errors that follow an earlier value.
- Separate suggested extraction and rule reviews from observed defects.
- Allow offline grading of saved TY2025 federal responses using the same scorer.

## Impact

Only the local benchmark and its CI checks change. Preserve the prompt, model
requests, reference isolation, existing scores and production filing behavior.
