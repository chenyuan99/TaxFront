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
python tests/tax-core-conformance/run.py \
  --native tests/tax-core-conformance/target/debug/tax-core-conformance \
  --wasm crates/tax-core/target/wasm32-unknown-unknown/release/tax_core.wasm
```

CI records transitive Python package versions; only the reference wheel is
hash-pinned. No packages are published or deployed by this workflow.
