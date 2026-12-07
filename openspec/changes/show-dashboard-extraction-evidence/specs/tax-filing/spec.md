## ADDED Requirements

### Requirement: Review extraction evidence in the signed-in dashboard
The dashboard SHALL fetch the signed-in caller's uploaded documents and summary through the deployed callable endpoints and show review reasons independently of processing status.

#### Scenario: A processed document has review reasons
- **WHEN** a processed upload has extraction review reasons
- **THEN** the dashboard explains each reason in plain language and the user can compare with the original.

### Requirement: Inspect retained values and provenance
The dashboard SHALL offer a disclosure for processed documents with retained scalar fields and available form, year, model and schema information.

#### Scenario: A field is zero or an identifier has leading zeros
- **WHEN** the user opens extraction details
- **THEN** the dashboard preserves those values and omits nested objects.

#### Scenario: A legacy upload lacks review metadata
- **WHEN** the user inspects a processed legacy upload
- **THEN** the dashboard indicates the information is unavailable.

### Requirement: Filter flagged uploads
The dashboard SHALL allow the user to show only processed documents with review flags, with the count computed from the current user's loaded records.

#### Scenario: Filtering and returning to the full list
- **WHEN** a user enables the filter
- **THEN** only flagged records are listed, with a distinct empty state when there are none.
- **AND** clearing the filter restores the original list.
