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

#### Scenario: Replace or edit selected income with the keyboard
- **WHEN** a user tabs back to a selected 5,000 and types 1
- **THEN** the taxable amount becomes 1 and the estimate uses that value
- **AND** valid grouped gross and applied amounts preserve selection endpoints and direction as commas disappear on focus

#### Scenario: Identify the income behind a result
- **WHEN** a single resident calculates with $40,000 entered and $50,000 previewed
- **THEN** the $717.50 schedule estimate identifies the $40,000 used on line 42 even on a narrow screen
- **AND** applying the preview and recalculating shows $1,270 based on $50,000
- **AND** threshold-skipped and rate-only results omit a line 42 attribution

#### Scenario: Locate and correct a preview error
- **WHEN** a deduction amount or required home choice fails validation
- **THEN** the affected control exposes its invalid state and references the guidance and error
- **AND** correcting the entry clears the invalid state and error link while retaining the guidance
- **AND** only the error or final preview amount is announced live
