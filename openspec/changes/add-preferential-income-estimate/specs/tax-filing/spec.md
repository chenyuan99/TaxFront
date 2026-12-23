## ADDED Requirements

### Requirement: Browser-local preferential-income estimate

TaxFront SHALL apply year-specific preferential federal rates only to separately confirmed qualified dividends and eligible net capital gain while keeping unsupported gain categories outside the estimate.

#### Scenario: Income crosses preferential rate bands

- **WHEN** a user enters qualified dividends or eligible net capital gain and completes an otherwise supported resident worksheet
- **THEN** TaxFront stacks the eligible amount above ordinary taxable income across the applicable 0%, 15%, and 20% bands and uses the smaller result versus regular tax on all taxable income

#### Scenario: Unsupported gain category

- **WHEN** the user cannot confirm that the entered amounts qualify for the limited worksheet
- **THEN** TaxFront directs the user to an independently prepared calculation and does not classify collectibles, section 1202/1250, Schedule D Tax Worksheet, foreign-earned-income, or child-tax amounts automatically

#### Scenario: Edit a confirmed amount

- **WHEN** the user changes either qualified dividends or eligible net capital gain after confirming the entries
- **THEN** the worksheet clears the confirmation and blocks progress for any remaining positive amount until the user confirms again
- **AND** a confirmation made before entering either amount cannot authorize a later entry

#### Scenario: Preserve confirmation for unrelated edits

- **WHEN** the user revisits income and changes only wages
- **THEN** the existing confirmation remains valid for the unchanged preferential amounts

#### Scenario: Existing ordinary estimate

- **WHEN** both preferential-income inputs are blank or zero
- **THEN** the existing ordinary federal, payment, New Jersey, review, and export results remain unchanged

### Requirement: Versioned preferential-income draft fields

TaxFront SHALL save preferential-income amounts only through an explicit local worksheet download and SHALL restore prior version 1 worksheet files without inventing amounts.

#### Scenario: Version 2 round trip

- **WHEN** a user saves and reopens a worksheet with preferential-income inputs
- **THEN** the exact decimal input strings are restored and eligibility assertions and calculated results remain absent

#### Scenario: Version 1 import

- **WHEN** a valid version 1 worksheet is opened
- **THEN** TaxFront restores its existing inputs and initializes both new preferential-income inputs as blank

