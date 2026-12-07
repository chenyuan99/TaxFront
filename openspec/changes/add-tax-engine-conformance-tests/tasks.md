## Tasks

- [x] Review upstream reference APIs, CC0 license and PyPI distribution hash.
- [x] Add isolated synthetic case generator and native/WASM adapters.
- [x] Cover all five statuses, year-specific rate boundaries, deduction values, wage-only return components and Schedule SE edge cases.
- [x] Add exact parity, explicit rounding tolerance and provenance requirements.
- [x] Add read-only CI and documentation without changing published package contents.
- [x] Verify conformance CI against the pinned reference: [run #1](https://github.com/chenyuan99/TaxFront/actions/runs/47729048797), 575 cases passed with exact native/WASM parity (480 ordinary, 20 deduction, 30 SE, 45 wage-only). No discrepancies exceeded tolerance.
