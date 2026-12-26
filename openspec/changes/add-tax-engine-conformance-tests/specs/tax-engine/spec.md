## ADDED Requirements

### Requirement: Independent synthetic conformance suite

TaxFront SHALL compare native and compiled WASM federal estimate components to a pinned independent reference implementation without modifying published package contents.

#### Scenario: Comparable tax schedules and deductions
- **WHEN** synthetic inputs span every supported reference filing status, year and ordinary bracket boundary
- **THEN** ordinary rate tax and base/additional deduction values match the upstream reference to exact cents

#### Scenario: Ordinary self-employment and wage-only returns
- **WHEN** synthetic records include wage-only returns and ordinary Schedule SE profits/losses, threshold and wage-base cases
- **THEN** supported wage-only components and SE wage base match exactly
- **AND** total SE and its deductible half match within one cent for documented rounding differences

#### Scenario: Native and WASM parity
- **WHEN** identical inputs are issued to native Rust and compiled WASM
- **THEN** every output field matches exactly
- **AND** missing cases, unexpected cases or oracle mismatches fail the CI job

#### Scenario: Explicit exclusions and provenance
- **WHEN** the suite runs
- **THEN** its reference version and wheel digest are pinned and no personal data is used
- **AND** 2027, full return liability, credits, special income, eligibility and state taxes are not silently compared
