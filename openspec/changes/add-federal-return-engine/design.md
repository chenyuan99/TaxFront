# Design

Reuse existing Rust rate and Schedule SE functions; do not port tax law from third-party code. The calculation order follows the ordinary resident estimate scope and IRS Publication 505 worksheets 2-1 and 2-3 (https://www.irs.gov/publications/p505). The caller confirms eligibility, permitted losses and all inputs. Subtract ordinary SE deductible half once. No claims of return completeness.

Native typed inputs use a deduction enum and optional payments. Calculate intermediate sums as i128, narrow explicitly to a symmetric i64 range for scalar WASM encoding. Nonnegative results and stable negative errors remain disjoint: signed fields are returned as positive/negative magnitudes and payment differences as excess/shortfall. No shared mutable memory. All money is bigint cents in JS and validated before ABI coercion. Existing exports are unchanged.

Version 0.3.0 is a new immutable release candidate, not a replacement for 0.2.1. CI packs the newly compiled SDK and independently checks pinned consumer archive integrity. Publication is still manual, main-only, and uses the validated npm artifact. The next PR will integrate the published SDK into both consumers and migrate the worksheet after registry and CI validation.

Upstream adoption: CC0 PSLmodels/Tax-Calculator is a candidate for independent future fixtures, not a dependency. UsTaxes, PolicyEngine US and OpenTax are AGPL references only; no code incorporated.
