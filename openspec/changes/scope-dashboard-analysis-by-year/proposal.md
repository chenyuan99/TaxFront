# Scope dashboard analysis by tax year

## Why

The Auditor requests 2024 documents and its checklist always uses 2024. An
Accountant run can read documents from multiple years and silently use a
different year's calculation defaults.

## What changes

Require one supported tax year for the signed-in agent callables. Bind the
selected year to document tools, calculations and the evidence checklist.
Use only reviewed year-specific references and disclose unavailable rules.
Keep the synthetic benchmark and local worksheet independent.

## Impact

Existing clients must send an integer taxYear from 2024 through 2027.
An omitted or invalid year returns invalid-argument before model access.
The dashboard exposes the year choice and clears results on year changes.
