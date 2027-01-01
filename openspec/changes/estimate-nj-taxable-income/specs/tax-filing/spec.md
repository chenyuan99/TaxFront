## ADDED Requirements

### Requirement: Use an NJ line 42 estimate in the guided worksheet
The worksheet SHALL offer the same optional full-year resident line 42 preview above the 2024 and 2025 thresholds and transfer only the confirmed amount into its existing NJ taxable income field.

#### Scenario: Compare income after deductions
- **WHEN** a joint resident with $20,000.01 gross applies $2,000 of exemptions, $3,000.01 of other deductions and a $10,000 elected property deduction
- **THEN** the worksheet uses $5,000 in its state estimate and comparison
- **AND** the saved draft contains the existing taxable income field without the breakdown or same-home answer

#### Scenario: Skip the helper
- **WHEN** the resident threshold is met or income is lower, or the worksheet uses rate-only mode
- **THEN** no deduction editor is offered

#### Scenario: Validate NJ amounts before review
- **WHEN** the user enters malformed comma grouping in NJ gross or taxable income
- **THEN** the worksheet retains the entry for correction and prevents review
- **AND** an invalid gross amount cannot enable the deduction preview or reuse an applied amount

#### Scenario: Save the intended keyboard edit
- **WHEN** the user types 1 after tabbing back to a selected 5,000 on line 42
- **THEN** the saved v3 draft records 1
- **AND** after applying and reopening a draft with 50,000.00, deleting one whole-dollar digit before the decimal yields a valid 5,000.00 that can be saved and calculated
