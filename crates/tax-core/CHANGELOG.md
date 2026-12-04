# Changelog

## 0.1.0

Initial standalone library release.

- Dependency-free, year-specific US federal ordinary income tax estimates and base standard deduction amounts.
- New Jersey ordinary resident rate-schedule estimates and ordinary self-employment tax estimates.
- Supported tax years: 2024–2027; integer-cent arithmetic with explicit unsupported-input errors.
- Native Rust API and existing scalar WebAssembly ABI for TaxFront's browser and Node consumers.

Scope: estimates only, not return preparation or filing. See README for official sources and exclusions.
