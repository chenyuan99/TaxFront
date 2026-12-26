## ADDED Requirements

### Requirement: Review of entered worksheet inputs

The browser worksheet SHALL show the active input amounts and choices separately from calculated results on its Review step.

#### Scenario: Review active amounts

- **WHEN** a valid estimate is reviewed
- **THEN** its entered income, adjustment, deduction, and selected optional state and payment inputs are shown with exact cents and signed amounts
- **AND** blank optional amounts are identified as not entered and treated as zero

#### Scenario: Inactive options

- **WHEN** a deduction, payment, or state field is not participating in the estimate
- **THEN** its inactive historical input is omitted from the recap
- **AND** the estimate and PDF export remain unchanged
