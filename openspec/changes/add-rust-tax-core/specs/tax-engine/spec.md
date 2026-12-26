## ADDED Requirements

### Requirement: Year-specific ordinary income tax estimates

The engine SHALL calculate federal ordinary income tax rate-schedule estimates
in integer cents for supported years and individual filing statuses.

#### Scenario: Supported year

- **WHEN** a consumer supplies a supported tax year, filing status and nonnegative taxable income in cents
- **THEN** the engine applies the corresponding IRS rate schedule and rounds only the final result to cents

#### Scenario: Invalid input

- **WHEN** a consumer supplies an unsupported year, filing status or monetary input
- **THEN** the engine rejects the request explicitly

### Requirement: Published base standard deduction

The engine SHALL expose the published base deduction for the selected tax year and filing status.

#### Scenario: Standard deduction lookup

- **WHEN** a consumer requests a base deduction for a supported year and status
- **THEN** the engine returns the corresponding base amount in cents

### Requirement: Portable computation

The engine SHALL expose equivalent deterministic calculations in native Rust and a JavaScript-compatible WASM module.

#### Scenario: WASM calculation

- **WHEN** JavaScript instantiates the compiled engine and invokes it with valid inputs
- **THEN** its results match the native engine and preserve integer-cent precision

### Requirement: Browser calculator integration

The calculator SHALL use the WASM engine locally for ordinary taxable income
with a selectable tax year of 2024 through 2027.

#### Scenario: Select a tax year and calculate

- **WHEN** a user selects a year and filing status and enters ordinary taxable income
- **THEN** the browser calculates the corresponding ordinary federal rate-schedule estimate without an API call carrying the income

#### Scenario: Change an input

- **WHEN** the user changes the year, filing status, or income
- **THEN** stale results are cleared until the next calculation

### Requirement: Firebase accountant integration

Federal tax estimates, base and additional standard deduction lookups, and
filing scenario comparisons SHALL call the shared WASM engine for the explicitly
selected year, defaulting to 2024 for existing callers.

#### Scenario: Historical callers

- **WHEN** an accountant tool is invoked without a tax year
- **THEN** the tool uses the 2024 schedule and preserves its response contract

#### Scenario: Another supported year

- **WHEN** an accountant tool is invoked with 2025, 2026, or 2027
- **THEN** the corresponding year is used and returned
- **AND** other year-limited tax tools are not combined with the estimate

#### Scenario: Deployment

- **WHEN** Firebase is built and deployed or the frontend production bundle is generated
- **THEN** both consumers use the same compiled WASM and adapter, and the Functions deployment includes the files needed at runtime
