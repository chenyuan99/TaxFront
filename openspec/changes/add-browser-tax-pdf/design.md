## Approach

Use the existing `pdf-oxide-wasm` package (MIT OR Apache-2.0) with its
browser-specific WASM entry. The review and report share the same calculated
summary; PDF generation does not recalculate tax. The optional engine is
separate from the small tax-core binary and loads on explicit download only.
The user receives a PDF Blob through a local object URL; downloaded copies
are under the user's control. No upload, persistence, account or new backend
endpoint is introduced.

## Boundaries

The library's AcroForm support is tested with the actual blank 2025 Form 1040
fixture, but field round-tripping is not proof of accurate return preparation
or visual appearance. Year-specific form mappings, rounding, appearances,
and other filing requirements remain in add-filing-pdf-output.
