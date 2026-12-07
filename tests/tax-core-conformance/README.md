# TaxFront independent conformance suite

Test-only reference: [PSLmodels/Tax-Calculator 6.9.1](https://github.com/PSLmodels/Tax-Calculator/releases/tag/6.9.1)
([CC0-1.0 license](https://github.com/PSLmodels/Tax-Calculator/blob/6.9.1/LICENSE)).
The oracle is installed from its [versioned PyPI wheel](https://pypi.org/project/taxcalc/6.9.1/#files)
with SHA-256 `2a10087568a4316c89b2b7a98af979cca78bbb8a6a9592e990a3dd94b2beaf4d`.
No upstream code is embedded, no filer data is used, and no production
dependency is added. The native adapter is a separate unpublished crate.

| Comparison | Years | Inputs | Tolerance |
|---|---|---|---|
| Ordinary rate-schedule tax | 2023–2026 | All five statuses, selected incomes, +/- one dollar around each bracket | Exact cents |
| Published base/additional deduction values | 2023–2026 | All five statuses | Exact cents |
| Wage-only return components | 2024–2026 | Three wage levels for each filing status; no other adjustments or income | Exact cents |
| Ordinary SE | 2024–2026 | Single filer loss, zero, minimum-earnings boundary, high profit, wage-base interaction | Exact wage base; one cent for ordinary SE and deductible half |

The SE comparison permits a single cent because TaxFront rounds components to
cents, whereas Tax-Calculator aggregates floating-point values. Native/WASM
parity is always exact. The saved case IDs and outputs are synthetic.

The reference release predates the final 2027 rates used by TaxFront;
2027 stays in the existing native/WASM unit suite. Full tax liability, preferential
rates, credits, QBI, additional Medicare, NIIT, state rules, official forms,
and eligibility are deliberately excluded. Reference disagreement is a review
signal; official year-specific IRS rules remain authoritative. For 2026 see
[IRS Rev. Proc. 2025-32](https://www.irs.gov/irb/2025-45_IRB).

## Run locally

Use Python 3.13+, Node 22 and the repository-pinned Rust toolchain.
Follow the CI wheel download and SHA-256 verification before installation.
Then from the repository root:

```sh
cargo build --locked --manifest-path tests/tax-core-conformance/Cargo.toml
cargo build --locked --release --target wasm32-unknown-unknown --manifest-path crates/tax-core/Cargo.toml
python tests/tax-core-conformance/run.py
```

The adapters use fixed build paths relative to the harness; arbitrary artifact
paths and executable paths are not accepted from CLI arguments.

CI records transitive Python package versions; only the reference wheel is
hash-pinned. No packages are published or deployed by this workflow.

## Performance benchmark

The conformance workflow also runs a steady-state benchmark with synthetic 2026
inputs. Run after compiling WASM and the optimized native benchmark:

```sh
cargo build --locked --release --manifest-path tests/tax-core-conformance/Cargo.toml --bin benchmark
python tests/tax-core-conformance/benchmark.py
```

- Ordinary rate schedule: 200,000 inputs (all five status codes, varied income).
  Compare optimized native Rust, the shipped WASM SDK's scalar API, Tax-Calculator
  scalar Numba calls, and a Numba-compiled loop using the same upstream SchXYZ.
- Ordinary SE totals: 20,000 inputs (varied net profit and covered wages).
  The Tax-Calculator payroll kernel also computes wages and additional fields;
  the timings are an interface comparison, not a like-for-like full payroll
  calculation speed ratio.
- Two untimed warmups and seven measured trials per target; report median,
  min, max, throughput and matching checksums. Inputs, initialization, JIT
  compilation and process launch are outside timed samples.
- Rust native release optimization and production WASM size optimization
  differ. Node timings include JS/WASM boundary and bigint overhead; they
  are not a measurement of raw WASM kernel speed or actual browser startup.
- Shared CI runner measurements are environment-specific; no timing threshold
  gates the build. Checksum mismatches fail; results do not establish filing
  correctness or full-return performance.
