# TaxFront Core performance benchmark

For federal return accuracy and coverage, see the [TaxCalcBench TY24 baseline](https://github.com/chenyuan99/TaxFront/blob/main/tests/taxcalcbench/README.md).

## Summary

TaxFront Core v0.3.0 was benchmarked against PSLmodels [Tax-Calculator 6.9.1](https://github.com/PSLmodels/Tax-Calculator/releases/tag/6.9.1), which uses Python and Numba. The benchmark compares overlapping 2026 tax calculation components, not complete returns or application latency.

**Recorded run:** [Tax core conformance #5, December 7, 2026](https://github.com/chenyuan99/TaxFront/actions/runs/47730215962). All 575 independent conformance cases passed, and the benchmark checksums matched across implementations.

## Environment and methodology

| Item | Configuration |
| --- | --- |
| Runner | GitHub Actions Ubuntu, x86-64, 4 vCPUs |
| CPU model | AMD EPYC 9V74 80-Core Processor (host model; 4 vCPUs exposed) |
| Rust | 1.100.1, optimized native release build |
| WASM | Production size-optimized Rust WASM, called through the Node SDK |
| Node | 22.23.5 |
| Python | 3.13.18 |
| Tax-Calculator | 6.9.1 (CC0), Numba 0.68.0 |
| Timing | Two untimed warmups; seven timed trials; median, minimum and maximum |

Inputs are deterministic, synthetic and generated before timing. Package imports, Rust/WASM compilation, WASM initialization, input generation, and Numba JIT warmup are excluded. Each timed run includes its result checksum so calculations cannot simply be discarded. Native and WASM use integer cents; Tax-Calculator uses floating-point dollar calculations, converted to cents for comparison. No GPU or explicit parallel execution is used.

## Federal ordinary income tax

200,000 taxable-income inputs, covering all five filing statuses and a range of taxable incomes. The Python scalar variant calls the upstream compiled SchXYZ function once per input. The compiled batch variant calls that same function within a Numba-compiled loop, eliminating the per-record Python/Numba boundary.

| Implementation | Median (ms) | Min (ms) | Max (ms) | Calculations/s |
| --- | ---: | ---: | ---: | ---: |
| Numba compiled batch | 0.645233 | 0.636190 | 0.715687 | 309,965,547 |
| Native Rust | 3.989444 | 3.923977 | 4.047189 | 50,132,299 |
| Rust WASM SDK | 29.561542 | 29.465390 | 29.653608 | 6,765,547 |
| Python calling Numba, scalar | 180.108938 | 179.419699 | 180.985112 | 1,110,439 |

**Checksum for all four targets:** 2,773,753,731,532 cents.

Relative to the Python scalar path, native Rust is approximately **45.1x faster**, WASM SDK is **6.1x faster**, and the compiled Numba batch is **279.1x faster**. The Numba batch is approximately **6.2x faster than current native Rust** for this particular workload. Native Rust is approximately **7.4x faster than the scalar WASM SDK**.

These ratios compare the measured implementations and interfaces, not the theoretical speed of either language.

## Ordinary self-employment tax

20,000 synthetic cases varying business profit/loss and Social Security-covered wages. Only the ordinary SE total is compared. The Tax-Calculator payroll kernel also calculates regular wage payroll taxes and other outputs; accordingly, the timings are **not a like-for-like full payroll engine comparison**.

| Implementation | Median (ms) | Min (ms) | Max (ms) | Calculations/s |
| --- | ---: | ---: | ---: | ---: |
| Native Rust | 0.062983 | 0.062953 | 0.063333 | 317,546,004 |
| Tax-Calculator payroll kernel | 2.328911 | 2.299136 | 2.337193 | 8,587,705 |
| Rust WASM SDK | 5.427478 | 5.402331 | 5.805416 | 3,684,953 |

**Checksum for all three targets:** 19,905,127,248 cents.

The native path computes the SE result directly, whereas the WASM SDK currently retrieves multiple fields through scalar exports. The reference payroll kernel materializes additional outputs. Do not interpret these numbers as a universal Rust-versus-Python speedup.

## Interpretation and limitations

- Numba can be exceptionally fast when the entire numerical loop is compiled, rather than crossing the Python/JIT boundary for each record.
- Rust provides an ahead-of-time, dependency-free native library and portable WASM SDK, with exact integer-cent arithmetic.
- WASM timings include JavaScript BigInt, SDK validation and the JS/WASM boundary. They do not measure raw WASM computation in isolation.
- The native benchmark uses Rust release optimization; the shipped WASM uses size optimization. This is a comparison of actual build configurations.
- Results are single-runner measurements and may vary with hardware, scheduling, toolchain and input distribution. They exclude cold starts, networking, browser/UI work, complete return calculations, credits and unsupported rules.
- Matching aggregate checksums are a benchmark consistency check, not a substitute for the 575 individual conformance test cases or official tax validation.

## Reproduce

See the [conformance harness README](https://github.com/chenyuan99/TaxFront/blob/main/tests/tax-core-conformance/README.md) for the pinned reference installation and verified wheel hash. From the repository root, after installing the reference and Rust WASM target:

```sh
cargo build --locked --release --manifest-path crates/tax-core/Cargo.toml --target wasm32-unknown-unknown
cargo build --locked --release --manifest-path tests/tax-core-conformance/Cargo.toml --bin benchmark
python tests/tax-core-conformance/benchmark.py
```

The [CI workflow](https://github.com/chenyuan99/TaxFront/blob/main/.github/workflows/tax-core-conformance.yml) runs the conformance and benchmark checks; benchmark output contains median, min, max, throughput and checksum in machine-readable form. The workflow fails on checksum mismatches, not on absolute performance thresholds.

## Potential improvements

1. Profile the native rate-schedule path before optimizing arithmetic; preserve exact cent rounding.
2. Explore an explicit batched WASM API to amortize boundary crossings and return multiple fields in one call.
3. Add cold-start, memory and end-to-end browser measurements separately.
4. Retain the existing conformance gate for every performance optimization.

No benchmark code or reference dependencies are included in the published TaxFront Core crate or SDK.
