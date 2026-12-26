# Design

The progress list renders buttons only for indices below the current step. A single backward navigation handler rejects current/future indices, clears obsolete results/error state, and moves the current step. An effect focuses the step heading only after a step change, not the first mount. Existing sequential validation and estimation stay unchanged. Reuse existing React and native HTML buttons, without additional dependencies.

## Compatibility and adoption

No tax-rule, calculation engine, package version, private persistence, Firebase, or official filing changes. Reuse the existing browser worksheet, React components and WASM integration instead of introducing a separate framework or porting upstream tax logic.
