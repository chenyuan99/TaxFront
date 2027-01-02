## ADDED Requirements

### Requirement: Federal overpayment applied from the previous year

The worksheet SHALL count a separately entered prior-year federal overpayment applied to the selected year exactly once when comparing payments and SHALL leave all tax components unchanged.

#### Scenario: Compare ordinary or preferential income
- **WHEN** a filer compares $1,234.56 withheld, $0.01 paid directly and $10.02 applied from the prior return
- **THEN** review and draft reports show $1,244.59 paid against the selected federal income tax and ordinary SE tax alone
- **AND** reports list the separate entry only when the filer includes reviewed inputs

#### Scenario: Change scope
- **WHEN** comparison is disabled
- **THEN** the entry is absent from the calculation and reviewed inputs
- **AND** changing the tax year clears the payment entries and opt-in

#### Scenario: Invalid entry
- **WHEN** the enabled amount is negative, malformed or outside the supported range
- **THEN** review and saving are blocked until corrected

### Requirement: Strict applied-payment drafts

The shared draft boundary SHALL preserve nonblank applied amounts in version 4 and SHALL retain strict field and amount validation for every version.

#### Scenario: Round trip
- **WHEN** a draft includes an explicit zero or a positive applied amount
- **THEN** reopening preserves the decimal string and any NJ resident inputs without results or eligibility confirmations
- **AND** invalid state combinations and unexpected keys are rejected

#### Scenario: Older file
- **WHEN** a version 1, 2 or 3 draft is opened
- **THEN** the new entry starts blank and saving without an entry continues to emit version 2 or 3
