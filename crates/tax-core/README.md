# TaxFront Core (`taxfront-core`)

A dependency-free Rust library with a browser and Node-compatible WebAssembly interface.
Version 0.3.0 (release candidate) supports federal ordinary rate-schedule estimates for 2023–2027
and retains New Jersey and ordinary Schedule SE estimates for 2024–2027. Federal estimates
cover all five individual filing statuses. Results are estimates, not return preparation.

Tax year 2026 is generally filed in 2027; tax year 2027 is generally filed in 2028.
Consumers must pass the year explicitly. Amounts cross the API as integer cents
(`i64` in Rust, `bigint` in JavaScript). The engine uses exact intermediates
and rounds the final rate-schedule estimate to cents.

## Native Rust usage

Add the published crate with `cargo add taxfront-core`. The library
import name is deliberately `tax_core` (and the WASM file is still
`tax_core.wasm`).

```rust
use tax_core::{ordinary_tax_cents, FilingStatus};

fn main() {
    let estimate = ordinary_tax_cents(2027, FilingStatus::Single, 5_202_500)
        .expect("supported year and taxable income");
    assert_eq!(estimate, 598_700);
}
```

This uses $52,025 of **already computed taxable ordinary income**, not gross
income, and returns $5,987.00. No personal data, network connection or external
service is required. The crate does not prepare, transmit or file tax returns.

## Scoped federal return estimate (2024–2027)

`estimate_federal_return(FederalReturnInputs)` composes ordinary income, AGI,
a caller-confirmed base standard or independently entered eligible deduction,
ordinary federal tax and ordinary Schedule SE for one self-employed individual.
Optional same-year federal payments produce a comparison against included
federal tax only. The caller confirms residency, eligibility and permitted
losses. Negative ordinary income and AGI are retained; monetary overflow fails.
Credits, special rates, other taxes, penalties, official tax tables and
filing rounding remain outside the estimate. It is not a Form 1040 calculation.

In the WASM SDK, call `core.estimateFederalReturn(input)`; see the typed
input/result definitions in `js/index.d.mts`. Existing exports are preserved.
Current deployed consumers remain pinned to 0.2.1 until release validation.

## Build and test

Native builds and tests work from the published crate. The JavaScript integration
and WASM synchronization steps below require the full TaxFront checkout.

```sh
cd crates/tax-core
rustup target add wasm32-unknown-unknown
cargo test --locked
cargo build --release --locked --target wasm32-unknown-unknown
node --test js/index.test.mjs # TaxFront repository only: shared JS adapter
```

The compiled artifact is `target/wasm32-unknown-unknown/release/tax_core.wasm`.
A Vite client can load its bytes from an application asset and pass them
to the same JS adapter that Node uses.

```js
import { createTaxCore } from "@taxfront/core";

const response = await fetch("/tax_core.wasm");
if (!response.ok) throw new Error("Could not load the tax engine");
const core = await createTaxCore(await response.arrayBuffer());
const tax = core.ordinaryTaxCents(2027, "single", 5_202_500n);
const baseDeduction = core.baseStandardDeductionCents(2027, "single");
```

Pass already-computed ordinary taxable income to `ordinaryTaxCents`.
The base deduction API supplies the published amount; eligibility, dependent
and additional deductions must be evaluated separately. Special rates, IRS
Tax Table lookup, credits, residency
and return filing are outside the ordinary federal rate-schedule estimate.
The final Form 1040 tax calculation may differ.

## npm SDK (v0.2.1)

After publication, use `npm install @taxfront/core@0.2.1`. Import
`loadTaxCore` from `@taxfront/core/browser` or `@taxfront/core/node`.
All calculations run locally; the separate federal, state and SE scope remains
explicit. Native import name `tax_core` and the original WASM ABI are retained.

## Sources and reference projects

- [IRS Revenue Procedure 2022-38](https://www.irs.gov/pub/irs-drop/rp-22-38.pdf), 2023 federal rates and deductions.

- [IRS Revenue Procedure 2023-34](https://www.irs.gov/pub/irs-drop/rp-23-34.pdf), 2024 rates and deductions.
- [IRS Revenue Procedure 2024-40](https://www.irs.gov/irb/2024-45_IRB), 2025 rates; base deductions revised by Rev. Proc. 2025-32.
- [IRS Revenue Procedure 2025-32](https://www.irs.gov/pub/irs-drop/rp-25-32.pdf),
  sections 4.01 and 4.14 (2026 rates and base deductions).
- [IRS Revenue Procedure 2026-35](https://www.irs.gov/irb/2026-48_irb),
  sections 3.01 and 3.15 (2027 rates and base deductions).
- [us-tax-brackets](https://github.com/gideonsolutions/us-tax-brackets) is
  an Apache-2.0 Rust reference for tax-table data and computation worksheets.
  Its published 1.0.1 release covers 2023–2025; future filing support needs the
  applicable year's official instructions.
- [UsTaxes](https://github.com/ustaxes/UsTaxes) illustrates local tax preparation
  and PDF output (AGPL-3.0).
- [PolicyEngine US](https://github.com/PolicyEngine/policyengine-us) and
  [Tax-Calculator](https://github.com/PSLmodels/Tax-Calculator) illustrate
  year-specific policy parameters and independent computational validation.
- [Filed OpenTax](https://github.com/filedcom/opentax) illustrates a typed
  computation graph and IRS-cited benchmark fixtures (AGPL-3.0).

The implementation is derived from IRS publications. These projects serve as
architecture and regression-testing references; their code is not incorporated.

## Integration

The React calculator loads the WASM asset through Vite and calculates ordinary
tax locally using the selected tax year. It accepts taxable income after
deductions. Firebase's accountant tools use the same adapter and artifact for
income estimates, standard deductions, and filing comparisons. Their default
year remains 2024; other years must be explicitly requested.

The applications install the identical v0.2.1 npm release artifact; the legacy
`functions/tax-core/` entrypoints re-export the installed SDK for compatibility.
Only the compiled `tax_core.wasm` is generated and checked in so npm builds and
Firebase packaging work without installing Rust at runtime. Regenerate the
binary from the repository root using Rust 1.100.1:

```sh
rustup target add wasm32-unknown-unknown
cargo build --locked --release --target wasm32-unknown-unknown --manifest-path crates/tax-core/Cargo.toml
node scripts/sync-tax-core.mjs
```

## New Jersey and ordinary Schedule SE

`stateIncomeTaxCents(year, "NJ", filingStatus, stateTaxableIncomeCents)`
returns a resident New Jersey ordinary rate-schedule estimate in cents for
2024–2027, using the published Table A/B brackets (2020 and after). Pass the
already-computed NJ taxable amount after state exemptions and deductions.
The frontend requests this separately from federal taxable income.
The API does not infer residency, exemptions, deductions, gross-income filing
thresholds, tax forgiveness or credits. Other states and years are rejected.
Use `supportsStateTax(year, "NJ")` to check availability.

`selfEmploymentTax(year, netProfitCents, coveredWagesCents = 0n)` estimates
ordinary Schedule SE for 2024–2027. Negative net profit is accepted; covered wages
must be nonnegative. The result includes net earnings (92.35% of positive net
profit), the annual Social Security wage base, both tax components, their sum,
and the deductible half. Earnings below $400 incur zero ordinary SE tax.
Wages already subject to Social Security tax reduce the available wage base.
Exact intermediates are used until individual components are rounded to cents;
the half deduction is rounded from their sum. Optional methods, church employee
income, Additional Medicare Tax and return-specific rounding are excluded.
The accountant tool keeps the historical 2024 default for callers omitting a year.

### Primary sources

- [NJ Division of Taxation: rate schedules 2020 and after](https://www.nj.gov/treasury/taxation/taxtables.shtml)
- [SSA contribution and benefit bases](https://www.ssa.gov/oact/cola/cbb.html)
- [IRS Schedule SE 2025](https://www.irs.gov/pub/irs-prior/f1040sse--2025.pdf)
