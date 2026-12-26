# Prepare taxfront-core for crates.io

## Why

Expose the deterministic Rust tax engine as a reusable native Rust library without requiring TaxFront's React or Firebase application.

## What changes

- Publish metadata, crate-local license, changelog and native usage documentation.
- Registry package name taxfront-core; retain the tax_core library name and WASM output path.
- Validate a self-contained Cargo package as part of CI; retain existing browser and Functions WASM parity verification.
- Document a deliberate first release from a reviewed commit, with a manual default-dry-run workflow and protected opt-in publishing. No automatic publication or tax calculation changes.
