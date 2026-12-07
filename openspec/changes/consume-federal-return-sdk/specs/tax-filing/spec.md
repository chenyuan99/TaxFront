## ADDED Requirements

### Requirement: Published federal return SDK integration

TaxFront SHALL use the pinned published federal return SDK for both frontend and Firebase and delegate the browser worksheet federal estimate to the typed Rust/WASM API.

#### Scenario: Review and PDF parity
- **WHEN** a user enters supported ordinary income, confirmed or entered deduction, and optional federal payments
- **THEN** the frontend translates validated values into exact cents and renders the engine result with its existing draft PDF summary
- **AND** independently entered NJ taxable income remains separate and NJ is excluded from the federal payment comparison

#### Scenario: Unsupported or absent inputs
- **WHEN** payment comparison is disabled or validation fails
- **THEN** absent payments do not appear as a comparison and invalid input prevents review
- **AND** signed income and AGI remain intact rather than clamping before the engine

#### Scenario: Package compatibility
- **WHEN** CI installs the two consumers
- **THEN** their pinned version, registry URL and integrity match the reviewed SDK
- **AND** existing calculator and Functions paths continue to work
