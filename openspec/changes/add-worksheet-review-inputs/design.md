# Design

Map the existing validated `TaxWorksheet` to labeled strings using the existing integer-cent parser and formatter. Separate the recap from calculated figures. Read only active branches, so invalid or stale hidden entries cannot break review. Reuse existing React and browser elements; no new dependency or copied upstream source.

## Compatibility and adoption

No tax-rule, calculation engine, package version, private persistence, Firebase, or official filing changes. Reuse the existing browser worksheet, React components and WASM integration instead of introducing a separate framework or porting upstream tax logic.
