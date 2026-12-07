# Design

A v1 envelope contains a fixed format identifier, version, and an allowlisted set of worksheet inputs. It excludes calculated amounts, progress, and eligibility attestations. Money remains decimal strings; blanks are valid incomplete inputs, malformed or out-of-range money is rejected. Readers reject unknown fields and versions, oversized files, and invalid enums/types. No persistence APIs, network calls or Firebase access. Import only from the introduction screen, with a warning that it replaces in-memory entries; return to basics and require standard-deduction confirmation again. Downloaded JSON is plaintext financial information, not an official return; warn before saving and use a generic filename.

## Adoption

- [UsTaxes](https://github.com/ustaxes/UsTaxes), AGPL-3.0: compare offline workflow only.
- [Tax-Calculator](https://github.com/PSLmodels/Tax-Calculator/blob/master/LICENSE), CC0-1.0: retain the already-pinned independent conformance reference; no tax rule change in this increment.
- [PolicyEngine US](https://github.com/PolicyEngine/policyengine-us), AGPL-3.0: reference for future eligibility scope, not ported.
- [Filed OpenTax](https://github.com/filedcom/opentax), AGPL v3 or commercial license: reference for return model/export boundaries only.
- [PDF Oxide](https://github.com/yfedoseev/pdf_oxide), MIT OR Apache-2.0: retain existing pinned draft PDF builder; official form population remains blocked by #102.

Implementation uses original code and built-in browser APIs, no upstream code, fixtures, or new dependencies. No new tax rules; existing year-specific estimates and limitations are unchanged.
