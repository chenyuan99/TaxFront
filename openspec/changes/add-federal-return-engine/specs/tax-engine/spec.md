## ADDED Requirements

### Requirement: Scoped federal return estimate

TaxFront Core SHALL provide deterministic ordinary resident federal estimates using typed inputs, exact cents and existing rate and ordinary Schedule SE APIs.

#### Scenario: Ordinary wages and confirmed deduction
- **WHEN** a caller supplies supported year/status, wages, other ordinary income and a confirmed base or independently determined deduction
- **THEN** the engine returns ordinary income, AGI, deduction, taxable income and ordinary federal tax
- **AND** taxable income cannot be negative

#### Scenario: Self-employment and payments
- **WHEN** a caller supplies permitted net profit/loss, covered wages, other adjustments and optional confirmed federal payments
- **THEN** the engine subtracts deductible half of ordinary SE tax exactly once, adds ordinary SE tax to included federal tax, and compares only those components with payments
- **AND** state taxes are excluded and absent payments are not treated as confirmed zeros

#### Scenario: Invalid inputs and signed result parity
- **WHEN** a year is unsupported, a nonnegative input is negative, or arithmetic exceeds the supported range
- **THEN** the engine fails explicitly rather than wrapping or coercing
- **AND** negative income and AGI are represented without colliding with WASM error codes

#### Scenario: Scope and compatibility
- **WHEN** the calculation is used in native Rust or compiled WASM
- **THEN** the results agree for identical inputs and existing APIs remain available
- **AND** the result describes included components only, not an actual Form 1040 result, refund or amount due
