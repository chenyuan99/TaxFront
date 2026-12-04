## Why

Users reviewing a browser-local estimate need a portable summary. Reuse the
existing open-source Rust/WASM PDF Oxide engine rather than implement PDF
serialization or form parsing in TaxFront.

## What Changes

- Offer an optional browser-local draft worksheet report at Review.
- Load PDF Oxide only when requested; retain the existing tax-core calculation.
- Prove AcroForm interoperability with a blank official 2025 IRS template in tests.
- Do not generate a populated official tax form or submit a return.

## Capabilities

### Modified Capabilities

- `tax-filing`: Download a draft estimate report.

## Impact

Frontend review, a lazy WASM dependency, and automated PDF regression tests.
The official form output proposal remains separately scoped.
