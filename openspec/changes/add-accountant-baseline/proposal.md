# Establish a federal Accountant baseline

## Why

The existing engine benchmark measures supported calculations. Evaluating the
Accountant also requires checking how it reads PDFs, reconciles a questionnaire
and returns a parseable Form 1040.

## What Changes

- Version the prompt collection and select the TY2025 US template for the Accountant benchmark.
- Use verified synthetic cases and the Accountant's Genkit model in an isolated, single-call path.
- Check exact and $5-tolerant matches separately from malformed or missing output.

## Impact

Only an explicit local live run calls the provider. The dashboard, Firebase callables,
existing 2024 preparation workflow and deterministic engine benchmark stay unchanged.
