## ADDED Requirements

### Requirement: Optional NJ resident threshold in the guided worksheet

The worksheet SHALL offer the full-year NJ resident threshold for 2024 and 2025 using an explicit NJ filing status and independent NJ-1040 income amounts.

#### Scenario: Gross income at or below the limit
- **WHEN** line 29 is at most $10,000 for single or separate filers or $20,000 for joint filers, heads of household or qualifying surviving spouses
- **THEN** the worksheet skips line 42, includes zero NJ ordinary tax and explains that filing may still be needed

#### Scenario: Gross income exceeds the limit
- **WHEN** line 29 exceeds the limit
- **THEN** the worksheet requires line 42 between zero and line 29 and applies the NJ schedule for the selected state status
- **AND** federal income tax and federal payments remain independent of state inputs

#### Scenario: Review and revise
- **WHEN** a user reviews, compares or downloads estimates
- **THEN** the review and reports describe the NJ method and the reviewed inputs show only active state fields
- **AND** changing year, federal status or NJ participation clears dependent state entries and changing line 29 clears line 42

#### Scenario: Rate schedule only
- **WHEN** the NJ status is blank or the year is 2026 or 2027
- **THEN** the worksheet uses independent NJ taxable income with the federal status and discloses the omitted threshold

### Requirement: Preserve the NJ calculation method in drafts

TaxFront SHALL use version 3 for resident-check drafts and keep schedule-only drafts compatible with the existing version 2 format.

#### Scenario: Round trip
- **WHEN** a resident draft is saved and reopened
- **THEN** the state status, gross income and applicable taxable amount survive without computed results or eligibility confirmations
- **AND** unfinished drafts still require normal validation before calculation

#### Scenario: Reject inconsistent fields
- **WHEN** a version 3 draft contains an unsupported year or status, inactive NJ choice, invalid amount, hidden line 42 or unexpected field
- **THEN** the reader rejects the draft

#### Scenario: Restore earlier drafts
- **WHEN** a version 1 or 2 draft is reopened
- **THEN** the worksheet retains its existing amounts and leaves the resident status and gross income blank
