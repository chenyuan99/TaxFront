# Evaluate Gemini 4 Carbon before dashboard rollout

## Why

The former Gemini 2.5 Flash endpoint served Gemini 3.5 Flash-Lite in run
50930382775. A stronger model needs a new control with the same tasks and
an independent check of the tool loop used by the dashboard.

## What changes

- Select Gemini 4 Carbon for the standalone Accountant and track the exact
  served version, prompt digest and applicable model rates.
- Add an optional, separately billed Genkit tool check on synthetic input.
  Keep this check outside every graded request and score.

## Impact

Only benchmark code and its workflow change. Keep dashboard deployment
separate until the tool integration has been verified.

## Recovery after an interrupted run

Support an explicit first case for running an unscored suffix. Keep all
successful trials if a provider request fails, identify unscored trials
without provider payloads and signal incomplete results to CI.
