# Design

A separate reset control requests confirmation using local component state. Cancel restores focus and leaves the draft and result untouched. Confirm invokes the existing in-memory reset, clears errors/results, and returns to the introduction. Reset controls remount on step changes; no use of browser storage/network, no effect on downloaded files.

## Compatibility and adoption

No tax-rule, calculation engine, package version, private persistence, Firebase, or official filing changes. Reuse the existing browser worksheet, React components and WASM integration instead of introducing a separate framework or porting upstream tax logic.
