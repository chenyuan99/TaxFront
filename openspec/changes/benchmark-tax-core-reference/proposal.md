# Benchmark TaxFront and Tax-Calculator

## Why

Independent conformance is green, but no measured speed comparison exists. Establish a reproducible benchmark for overlapping calculation components before expanding the engine.

## What changes

- Benchmark 2026 ordinary rate-schedule tax with identical synthetic income/status cases in optimized native Rust, browser/Node WASM SDK, Tax-Calculator scalar Numba calls and a compiled Numba batch loop.
- Compare ordinary Schedule SE totals with the same synthetic profits/covered wages; Tax-Calculator's payroll kernel also computes additional fields, so label that comparison separately.
- Exclude input generation, package import, JIT compilation and WASM initialization from steady-state timing; report seven samples, median throughput and matching checksums.
- Add non-threshold benchmark reporting to conformance CI; no production dependencies or changes to immutable v0.3.0.
