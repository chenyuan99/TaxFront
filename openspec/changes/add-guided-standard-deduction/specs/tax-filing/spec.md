## ADDED Requirements

### Requirement: Guided standard deduction estimate

The browser worksheet SHALL provide an optional explicitly confirmed standard deduction estimate for supported ordinary resident return years and statuses, without automatically determining eligibility.

#### Scenario: Dependent floor and cap

- **WHEN** the user confirms a taxpayer or joint spouse can be claimed as a dependent and enters the separately determined earned income
- **THEN** the estimate uses the larger of the year-specific floor and earned income plus the year-specific supplement, capped at the regular WASM base deduction

#### Scenario: Age and blindness additions

- **WHEN** the user confirms qualifying age and blindness boxes
- **THEN** the applicable married/surviving-spouse or unmarried per-box amount is added to the computed base
- **AND** only joint returns can include spouse boxes in the helper

#### Scenario: Eligibility or MFS itemization not confirmed

- **WHEN** overall eligibility is not confirmed, dependency status is unanswered, or a married-filing-separately spouse itemizes or has an unknown itemization status
- **THEN** no estimate can be applied
- **AND** user can enter an independently determined eligible deduction instead

#### Scenario: Explicit application and immutable package

- **WHEN** the user applies a displayed estimate
- **THEN** only the amount is copied to the existing entered deduction field used by the published WASM estimator
- **AND** eligibility answers remain browser-local and are not exported
- **AND** changing tax year or filing status clears the entered amount
- **AND** the published SDK version and worksheet file format remain unchanged

#### Scenario: Unsupported situations

- **WHEN** users need special separate-return spouse adjustments, itemization or separate enhanced senior deductions
- **THEN** the calculator does not compute those adjustments and directs users to independently confirmed values
