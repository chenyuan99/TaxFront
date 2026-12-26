# Changelog

## 0.3.0 (release candidate)

- Add typed native and WASM ordinary federal return estimate (2024–2027).
- Compose existing income tax and ordinary Schedule SE, confirmed deduction,
  signed AGI and optional federal payment comparison with checked integer cents.
- Retain existing scalar APIs. No return filing or actual refund calculation.

## 0.2.1

Corrected release: the immutable 0.2.0 registry package was an earlier
candidate with a different native API. This patch release restores the
reviewed v0.1 compatibility and aligns the Rust and npm SDK versions.


- Add 2023 federal rate schedules and deductions, retaining all v0.1.0 APIs.
- Public browser/Node npm SDK, version-pinned app integration, release CI.
- NJ and Schedule SE remain supported for 2024–2027.
- Form 1040 tax-table and filing compatibility remain out of scope.

## 0.1.0

Initial standalone library release.

- Dependency-free, year-specific US federal ordinary income tax estimates and base standard deduction amounts.
- New Jersey ordinary resident rate-schedule estimates and ordinary self-employment tax estimates.
- Supported tax years: 2024–2027; integer-cent arithmetic with explicit unsupported-input errors.
- Native Rust API and existing scalar WebAssembly ABI for TaxFront's browser and Node consumers.

Scope: estimates only, not return preparation or filing. See README for official sources and exclusions.
