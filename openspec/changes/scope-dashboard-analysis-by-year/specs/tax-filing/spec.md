## ADDED Requirements

### Requirement: Year-scoped dashboard agents

TaxFront SHALL bind both dashboard agents, their tools and the cross-form
checklist to a single supported tax year supplied by the caller.

#### Scenario: Select a tax year
- **WHEN** the user chooses a supported tax year and requests analysis
- **THEN** the Accountant and Auditor receive the same integer year and the selected filing status reaches the Accountant
- **AND** the server sets taxYear on both structured reports and rejects a model-supplied year field
- **AND** changing the year clears the previous result

#### Scenario: Reject an ambiguous request
- **WHEN** a single-agent or combined request omits taxYear or supplies a non-integer or unsupported value
- **THEN** return invalid-argument before reading documents or invoking a model

#### Scenario: Restrict evidence to the selected year
- **WHEN** a user has documents from multiple years or without a confirmed year
- **THEN** list and detail tools expose only the authenticated user's matching-year records, including legacy year strings
- **AND** the Auditor checklist uses only matching-year uploads and profile evidence

#### Scenario: Respect the request year in calculations
- **WHEN** a dashboard agent calls an estimate tool without a year
- **THEN** the tool uses the selected analysis year
- **AND** an explicit conflicting year fails without calculating
- **AND** tools with rules limited to 2024 do not apply them to a later year

#### Scenario: Keep review evidence within its scope
- **WHEN** the selected year lacks verified Schedule B threshold instructions
- **THEN** omit the threshold finding and explain the limit instead of reusing a different year's authority
