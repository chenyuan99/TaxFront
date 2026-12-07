## Tasks

- [x] Design identical synthetic inputs and comparable output checksums.
- [x] Add optimized native, WASM and reference benchmarks.
- [x] Add non-gating performance reporting with correctness checks to conformance CI.
- [x] Document limitations and reproducibility.
- [x] Run real CI and record results: [run #5](https://github.com/chenyuan99/TaxFront/actions/runs/47730215962). 575 conformance cases and matching benchmark checksums. AMD EPYC 9V74 runner, median of seven trials: ordinary rate (200,000) Rust 3.989 ms, WASM SDK 29.562 ms, Python/Numba scalar 180.109 ms, compiled Numba batch 0.645 ms. SE (20,000): Rust 0.063 ms, WASM SDK 5.427 ms, broader Tax-Calculator payroll kernel 2.329 ms.
