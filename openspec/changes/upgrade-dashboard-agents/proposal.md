# Move the Accountant and Auditor to Gemini 4 Carbon

## Why

The dashboard requested a retired 2.5 Flash alias. Pin the reviewed model
explicitly and keep the benchmark aligned with the agents after rollout.

## What changes

- Use a shared server-side Carbon model ID for the two agents and control.
- Preserve authentication, prompts, five-turn tool execution and checklist logic.
- Leave document extraction and client chat unchanged.

## Impact

Invocations use Carbon rates and may take longer. Validate the synthetic
tool round trip before production rollout. Merging deploys Firebase Functions.
