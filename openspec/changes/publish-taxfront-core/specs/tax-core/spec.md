## ADDED Requirements

### Requirement: Standalone Rust distribution

The tax engine SHALL be independently packageable without requiring the TaxFront web application.

#### Scenario: Verify registry package

- **WHEN** Cargo packages the taxfront-core crate
- **THEN** it includes only necessary source, native tests, license and public documentation, and the packaged source compiles independently.

#### Scenario: Preserve existing consumers

- **WHEN** the crate is built for wasm32-unknown-unknown
- **THEN** the generated artifact remains tax_core.wasm and existing adapter integration tests continue to pass.
