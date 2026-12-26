## 1. Implement the return model

- [x] 1.1 Review current worksheet and primary calculation references.
- [x] 1.2 Implement typed Rust inputs/results and checked arithmetic.
- [x] 1.3 Expose scalar WASM ABI and typed bigint SDK.
- [x] 1.4 Add native and compiled-WASM regression fixtures, including signed loss and overflow.
- [x] 1.5 Prepare a distinct 0.3.0 candidate and document scope.
- [x] 1.6 Verify native/WASM and package CI; validate both unchanged consumers.

## 2. Follow-up after approval

- [x] Publish the reviewed 0.3.0 crate and SDK manually; verify immutable registry contents. (Release runs #17 and #19; crates archive verified and npm provenance signed.)
- [ ] Pin both consumers to the published SDK; migrate worksheet composition and run browser/PDF parity tests (tracked in consume-federal-return-sdk).
- [ ] Evaluate independent CC0 reference fixtures for further tax rules.
