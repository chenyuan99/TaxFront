## ADDED Requirements

### Requirement: New Jersey ordinary income rate-schedule estimates

The engine SHALL apply the published New Jersey Table A or B ordinary income
rate schedule to separately supplied NJ taxable income in integer cents for
2024–2027.

#### Scenario: State schedule and filing status

- **WHEN** a supported NJ tax year, filing status and nonnegative NJ taxable income are supplied
- **THEN** the native and WASM engine return the corresponding progressive rate-schedule estimate

#### Scenario: Unsupported rule

- **WHEN** another state or unsupported year is requested
- **THEN** the engine rejects the request explicitly rather than applying an approximation

#### Scenario: Browser inputs

- **WHEN** a user selects New Jersey in the calculator
- **THEN** the browser requires independent NJ taxable income and uses the local WASM engine
- **AND** other states are not offered
- **AND** changing an input clears stale estimates
- **AND** combined tax is shown as an amount, not a sum of effective rates with different denominators

#### Scenario: Accountant state estimate

- **WHEN** the accountant receives confirmed NJ taxable income and tax year
- **THEN** its state estimate uses the same WASM rules
- **AND** the result discloses exclusions such as state filing thresholds, credits, local taxes and liability adjustments

### Requirement: Year-specific ordinary self-employment tax estimates

The engine SHALL estimate ordinary Schedule SE for 2024 through 2027 with
published annual Social Security wage bases and exact monetary intermediates.
It SHALL return components, total and deductible half in integer cents.

#### Scenario: Loss or small earnings

- **WHEN** net profit is negative or net earnings are below $400
- **THEN** ordinary Schedule SE tax is zero

#### Scenario: Covered wages

- **WHEN** the individual has wages already subject to Social Security tax
- **THEN** only the remaining annual wage base is available for the Social Security component
- **AND** the ordinary Medicare component is not capped by that wage base

#### Scenario: Year selection and invalid values

- **WHEN** the accountant requests a supported year
- **THEN** the tool returns that year's wage base and the WASM result
- **AND** omission of the year retains the historical 2024 default
- **AND** unsupported years and negative covered wages fail explicitly

#### Scenario: Scope of estimate

- **WHEN** the ordinary self-employment estimate is displayed or returned
- **THEN** consumers are told that Additional Medicare Tax and special Schedule SE methods are excluded
