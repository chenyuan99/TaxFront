## ADDED Requirements

### Requirement: Official form discovery
The form guide SHALL expose official IRS publications by verified revision and clearly distinguish general resources from saved-profile guidance.

#### Scenario: Select a verified revision
- **WHEN** a visitor selects a verified form and year
- **THEN** the guide offers the matching IRS form and instructions, including integrated instructions for Form 8843

#### Scenario: Browse other years
- **WHEN** the desired revision is outside the verified publication set
- **THEN** the guide provides IRS directory access without substituting another year's PDF

#### Scenario: Search the catalog
- **WHEN** a visitor searches by identifier or a common use and chooses a category
- **THEN** matching cards offer explicit official product links and the guide directs visitors to IRS instructions for applicable deadlines

#### Scenario: Explain profile recommendations
- **WHEN** the user's saved profile is available
- **THEN** the guide explains the year and residency or excluded-days facts supporting the displayed forms, independently of the browse selection

#### Scenario: Missing or inaccessible profile
- **WHEN** saved facts are missing, unreadable or belong to a different account
- **THEN** the guide communicates missing or unavailable guidance and leaves general browsing accessible
