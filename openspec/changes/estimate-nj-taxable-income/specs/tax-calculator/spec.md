## ADDED Requirements

### Requirement: Preview NJ resident taxable income
The calculator SHALL offer an optional local line 42 estimate only for full-year NJ resident statuses with valid line 29 income above the 2024 or 2025 threshold.

#### Scenario: Reconcile deductions before replacing manual income
- **WHEN** a single resident enters $60,000 on line 29, $1,000 on line 30, $2,000 across lines 31–37c and $7,000 on line 41
- **THEN** the preview shows $3,000 on line 38, $57,000 on line 39 and $50,000 on line 42
- **AND** only explicit application replaces editable taxable income and clears the prior calculation

#### Scenario: Validate deductions and the election
- **WHEN** any amount is blank, negative or invalid, line 41 exceeds $15,000, or a positive separate-return deduction lacks a same-home answer or exceeds $7,500 for a shared main home
- **THEN** the calculator blocks transfer and preserves direct entry

#### Scenario: Excess deductions
- **WHEN** the permitted deductions and exemptions exceed line 29
- **THEN** the estimate offers zero taxable income

#### Scenario: Leave the current estimate
- **WHEN** the editor closes or gross income, filing status or year changes
- **THEN** the provisional breakdown is discarded

#### Scenario: Correct a misplaced separator before using NJ income
- **WHEN** someone enters `10,000,00` for line 29
- **THEN** the field preserves the text, hides the preview and prevents a calculation until corrected
- **AND** a corrected `10,000.00` qualifies for the threshold and `10000.01` enables the preview

#### Scenario: Keep a manual NJ amount intact while editing
- **WHEN** someone enters `5,00` in the NJ taxable income field in resident or rate-only mode
- **THEN** the calculator preserves the text and blocks the estimate until the grouping is corrected
- **AND** focusing and leaving a valid amount without editing preserves the calculation
