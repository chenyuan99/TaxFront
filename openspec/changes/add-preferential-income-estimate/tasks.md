# Tasks

- [x] Verify year-specific IRS thresholds, worksheet order, and upstream licensing/provenance.
- [x] Implement exact-cent preferential bands using the immutable published SDK's ordinary-rate API.
- [x] Integrate inputs, review/payment results, local file v2 compatibility, and draft exports.
- [x] Add synthetic boundary, regular-tax-cap, legacy-file, route, and PDF/report regressions.
- [x] Update user documentation and run frontend lint, tests with coverage, and production build.
- [x] Run strict OpenSpec validation.
- [x] Isolate income and saved-amount validation and test fresh confirmation, zero amounts, negative inputs, and version-specific field rejection.
- [x] Reproduce and fix stale confirmation after either preferential input changes, including edits from review and initial entry after an early check.
- [x] Verify unrelated edits preserve confirmation and zero amounts remain optional. Run strict OpenSpec, frontend and browser WASM checks.
- [x] Reproduce missing federal differences across rate methods and pair the existing amounts for comparison.
- [x] Test both directions, omitted bands, NJ scope changes and baseline reuse. Update the guide and validate OpenSpec, frontend and WASM.
- [x] Identify a strictly lower regular tax in review and both draft formats. Check ties, payments and comparisons across methods.
- [x] Exercise both IRS boundaries for all 20 year/status combinations with the published SDK. Update the guide and validate the change.
