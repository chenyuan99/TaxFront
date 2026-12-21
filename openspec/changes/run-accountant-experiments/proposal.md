# Measure the standalone Accountant baseline

## Why

A comparison with a verifier needs a repeatable single-pass control. Track the
model that served each response, its token use and latency alongside accuracy.

## What changes

- Run verified TY25 federal cases through Inspect AI and the existing Genkit bridge.
- Support offline preparation, offline replay and explicit live trials with case and repeat identifiers.
- Report exact and lenient accuracy, attribution, generation time, token counts
  and estimated standard API cost. Preserve missing measurements as unknown.

## Impact

The evaluation helper and benchmark tooling change. The deployed Accountant
prompt, tools, model selection and filing behavior stay the same.
