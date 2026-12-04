# TaxFront tax-core

A dependency-free Rust library with a browser and Node-compatible WebAssembly interface.
The first release implements **ordinary federal income tax rate-schedule estimates**
for tax years 2024–2027, across all five individual filing statuses.

Tax year 2026 is generally filed in 2027; tax year 2027 is generally filed in 2028.
Consumers must pass the year explicitly. Amounts cross the API as integer cents
(`i64` in Rust, `bigint` in JavaScript). The engine uses exact intermediates
and rounds the final rate-schedule estimate to cents.

## Build and test

```sh
cd crates/tax-core
rustup target add wasm32-unknown-unknown
cargo test --locked
cargo build --release --locked --target wasm32-unknown-unknown
node --test js/index.test.mjs
```

The compiled artifact is `target/wasm32-unknown-unknown/release/tax_core.wasm`.
A Vite client can load its bytes from an application asset and pass them
to the same JS adapter that Node uses.

```js
import { createTaxCore } from "../../functions/tax-core/index.mjs";

const response = await fetch("/tax_core.wasm");
if (!response.ok) throw new Error("Could not load the tax engine");
const core = await createTaxCore(await response.arrayBuffer());
const tax = core.ordinaryTaxCents(2027, "single", 5_202_500n);
const baseDeduction = core.baseStandardDeductionCents(2027, "single");
```

Pass already-computed ordinary taxable income to `ordinaryTaxCents`.
The base deduction API supplies the published amount; eligibility, dependent
and additional deductions must be evaluated separately. Special rates, IRS
Tax Table lookup, credits, payroll/self-employment taxes, state taxes, residency
and return filing are outside this initial rate-schedule estimate.
The final Form 1040 tax calculation may differ.

## Sources and reference projects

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

The JavaScript adapter and TypeScript declarations live in `functions/tax-core/`
and are shared directly by both consumers and the native WASM integration tests.
Only the compiled `tax_core.wasm` is generated and checked in so npm builds and
Firebase packaging work without installing Rust at runtime. Regenerate the
binary from the repository root using Rust 1.100.1:

```sh
rustup target add wasm32-unknown-unknown
cargo build --locked --release --target wasm32-unknown-unknown --manifest-path crates/tax-core/Cargo.toml
node scripts/sync-tax-core.mjs
```
