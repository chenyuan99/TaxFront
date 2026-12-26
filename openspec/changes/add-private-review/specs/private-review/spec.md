## ADDED Requirements

### Requirement: Local preparation

TaxFront SHALL prepare an authenticated private review locally without saving or uploading the original input.

#### Scenario: Local preview

- **WHEN** a signed-in user prepares a private question or supported document
- **THEN** a read-only preview shows the proposed outgoing question and categories, using distinct aliases for detected parties and keeping the alias key local
- **AND** the user can return to the original input without sending

#### Scenario: Preparation fails

- **WHEN** local AI is unavailable or the preview fails validation
- **THEN** sending is blocked and the original is never substituted

### Requirement: Explicit disclosure

TaxFront SHALL send only the approved validated question and review categories to a dedicated authenticated service.

#### Scenario: User approves

- **WHEN** the user requests cloud analysis
- **THEN** the service receives only the question, review role, form, year and topic and returns an answer and checks without looking up saved documents
- **AND** original names may be restored locally on request

#### Scenario: Invalid request

- **WHEN** the request is unauthenticated, contains extra data or fails content validation
- **THEN** the service rejects it before model access

#### Scenario: Local answer and reset

- **WHEN** the user chooses an on-device answer
- **THEN** no cloud analysis request is made
- **AND** clearing the review or leaving the page discards the answer and alias key
