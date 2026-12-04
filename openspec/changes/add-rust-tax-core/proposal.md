## Why

TaxFront's calculator and AI tax tools maintain separate bracket tables.
A shared Rust WASM core gives future consumers consistent year-specific
ordinary income tax estimates with exact monetary arithmetic.

## What Changes

- Add a portable Rust library and JavaScript WASM adapter.
- Support published tax year 2024–2027 rate schedules and base deductions.
- Add native and WASM tests with IRS-cited expected values.

## Impact

Integrates both React calculator and Firebase accountant tax tools using a single generated WASM artifact. Other 2024-only tools retain their existing filing workflow.
