# Blank IRS test fixture

- Source: [IRS 2025 Form 1040](https://www.irs.gov/pub/irs-prior/f1040--2025.pdf)
- SHA-256: `3d31c226df0d189ced80e039d01cf0f8820c1019681a0f0ca6264de277b7e982`

The unmodified blank government template is used only in automated tests with
synthetic field values. It is not bundled in the production frontend. A field
round-trip demonstrates PDF library interoperability, not verified tax-line
mapping, appearance fidelity, or eligibility for filing.
