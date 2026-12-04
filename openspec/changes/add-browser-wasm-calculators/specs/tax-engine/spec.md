## ADDED Requirements

### Requirement: Independent public browser calculator

The public calculator SHALL load independently of Firebase, using the shared
browser WASM module for supported federal, New Jersey and ordinary Schedule SE
calculations.

#### Scenario: Public route
- **WHEN** a visitor opens /calculator
- **THEN** calculator inputs and outputs are available without initializing Firebase or requiring authentication
- **AND** the entered monetary inputs are not submitted to a calculation server

#### Scenario: Engine unavailable
- **WHEN** the WASM asset fails to load
- **THEN** calculation actions are disabled and the user can retry
- **AND** a successful retry enables both calculators using the same instance

### Requirement: Browser ordinary Schedule SE estimate

The calculator SHALL expose a separate Schedule SE estimate using the shared
engine for supported years 2024–2027.

#### Scenario: Positive or negative net profit
- **WHEN** an individual enters net profit or loss and nonnegative Social Security-covered wages
- **THEN** the calculator returns the engine's net earnings, annual wage base, tax components, total and deductible half
- **AND** displayed monetary amounts preserve the exact cent results

#### Scenario: Invalid input or changed year
- **WHEN** a monetary amount is invalid or an input changes
- **THEN** stale results are cleared and invalid calculations fail explicitly

#### Scenario: Independent estimates
- **WHEN** the user calculates both income tax and self-employment tax
- **THEN** the income-tax combined amount includes only federal and NJ ordinary income estimates
- **AND** the self-employment deduction is not automatically applied
- **AND** the scope and exclusions of the estimate are disclosed
