# @taxfront/core
Dependency-free, offline WASM SDK. Federal estimates support 2023–2027; New
Jersey and ordinary Schedule SE estimates support 2024–2027. Exact bigint
cents; initialize once and calculate synchronously. All v0.1 native/ABI features
are preserved. Estimates are not Form 1040 filing calculations.

```js
import { loadTaxCore, dollarCents } from "@taxfront/core/browser";
const core = await loadTaxCore();
core.ordinaryTaxCents(2025, "single", dollarCents("48475"));
```

Node ESM: `@taxfront/core/node`; CommonJS via the same subpath (Node
22.12+ for synchronous dollar parsing). Hosts may supply bytes to
`createTaxCore` from the package root, or an explicit local WASM asset URL
to the browser loader. See index.d.mts and the crate README for scope.

## Scoped ordinary federal estimate (0.3.0 candidate)

```js
core.estimateFederalReturn({
  year: 2026, filingStatus: "single", wagesCents: 6_650_000n,
  otherOrdinaryIncomeCents: 0n, netProfitCents: 0n, coveredWagesCents: 0n,
  otherAdjustmentsCents: 0n, deduction: { kind: "confirmed_base_standard" },
  payments: { withholdingCents: 580_000n, estimatedPaymentsCents: 1n }
});
```

Caller confirms resident status, eligible deduction, income, permitted losses
and payments. Supports 2024–2027. The result excludes credits, preferential
rates, other taxes and filing rounding; payment comparison is not a refund
or balance due. Optional payments omitted means no comparison.
