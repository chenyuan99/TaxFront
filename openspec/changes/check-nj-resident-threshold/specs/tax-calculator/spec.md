## ADDED Requirements

### Requirement: New Jersey full-year resident threshold

The quick calculator SHALL offer an optional full-year resident check for 2024 and 2025 using an explicit NJ filing status and NJ-1040 line 29 gross income.

#### Scenario: At or below the threshold
- **WHEN** line 29 is at most $10,000 for single or separate filers or $20,000 for joint filers, heads of household or qualifying surviving spouses
- **THEN** the calculator skips line 42, shows zero NJ ordinary income tax, and includes only federal income tax in the combined amount
- **AND** it explains the threshold and warns that filing may be needed for withholding, payments or credits

#### Scenario: Above the threshold
- **WHEN** line 29 exceeds the threshold by even one cent
- **THEN** a separate line 42 amount is required and the browser applies the WASM schedule for the selected NJ status
- **AND** the federal estimate continues to use the federal status

#### Scenario: Incomplete or inconsistent inputs
- **WHEN** gross income is missing or invalid in resident mode, or required taxable income is invalid or exceeds gross income
- **THEN** calculation shows an error and no previous income estimate remains

#### Scenario: Change scope
- **WHEN** the user changes the year, state, filing status or resets the form
- **THEN** the calculator clears stale results and dependent NJ amounts
- **AND** a threshold crossing cannot reuse a hidden taxable amount

#### Scenario: Schedule only
- **WHEN** the user keeps the default schedule option or selects 2026 or 2027
- **THEN** the calculator uses independent NJ taxable income and the existing filing status, and discloses that it excludes the threshold

#### Scenario: Understand the optional status on focus
- **WHEN** a keyboard user focuses the NJ status selector in a supported year
- **THEN** the control has a visible focus indicator and an accessible description explaining full-year residency and linking to that year's NJ instructions

#### Scenario: Keep the two filing statuses independent
- **WHEN** the user changes only NJ status and re-enters the same NJ amounts
- **THEN** the NJ estimate uses the new status while the federal estimate is unchanged
- **AND** changing federal status or leaving NJ clears the NJ selection, both NJ amounts and the previous estimate
