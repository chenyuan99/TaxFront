## Evidence and scope

Form 1040 line 26 combines current estimates and amounts applied from the previous return for [2024](https://www.irs.gov/pub/irs-prior/f1040--2024.pdf), [2025](https://www.irs.gov/pub/irs-prior/f1040--2025.pdf) and [2026](https://www.irs.gov/pub/irs-pdf/f1040.pdf). The [2025 instructions, page 39](https://www.irs.gov/pub/irs-prior/i1040gi--2025.pdf) cover amended returns and allocation. For 2027 planning, the 2026 form line 36 explicitly allows application toward 2027 estimated tax. No 2027 form mapping is assumed.

The filer supplies only the amount actually credited to this year's federal estimated tax, after any allocation. Do not infer it from a refund, a prior draft, a UsTaxes record or a state payment. An entered line 26 total would double count the applied amount if also entered separately.

## Decisions

Use the existing strict dollar parser and sum both estimated-tax inputs as bigint cents for the pinned Rust/WASM SDK. Use its payment total for both paths. With preferential income, measure the difference against the selected income tax plus ordinary SE tax, since the SDK alone estimates ordinary income. Leave NJ and combined estimated tax unchanged.

Write v4 only for a nonblank applied amount, including explicit zero. Require the v2 fields plus appliedOverpayment, njStatus and njGross. Two blank NJ fields mean no resident check. Otherwise run the v3 checks. Older versions start with a blank applied amount. Keep disabled entries editable like existing payment fields, omit them from calculations and recaps while disabled, and clear all three on year change. Reuse the input-only schema for local files, optional account copies and offline review. Older readers reject v4, so update readers before sharing.

## Adoption

No third-party code or fixtures imported. [UsTaxes](https://github.com/ustaxes/UsTaxes/blob/ed7c5057b5089939841ce285552c7951af346c38/LICENSE) (local forms), [PolicyEngine US](https://github.com/PolicyEngine/policyengine-us/blob/ce6020cd012ab5f46ebddfc1bbb492830700fcfb/LICENSE) (household rules) and [Filed OpenTax](https://github.com/filedcom/opentax/blob/7c6375ae92c8295d026aae39010152d048f2ed8d/LICENSE) (typed form totals) remain AGPL references only. [Tax-Calculator](https://github.com/PSLmodels/Tax-Calculator/blob/5feb8f9edc47c4623cdbbd8d4d0a3a7d36c24e6c/LICENSE) offers CC0 reference calculations but cannot establish how much a filer actually applied. Use synthetic entries and the existing [PDF Oxide](https://github.com/yfedoseev/pdf_oxide/blob/830f0e36f0e69e3cd7c7c844b2e0e2c4ba8aedde/Cargo.toml) draft engine (MIT OR Apache-2.0). Official forms remain gated by [#102](https://github.com/chenyuan99/TaxFront/issues/102).
