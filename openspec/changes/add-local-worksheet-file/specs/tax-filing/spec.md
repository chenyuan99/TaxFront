## ADDED Requirements

### Requirement: Explicit local worksheet file

The worksheet SHALL allow explicit export and restore of a versioned input-only JSON draft without transmitting or automatically persisting any input.

#### Scenario: Save and restore a draft
- **WHEN** a user downloads a valid draft and selects it on the introduction screen
- **THEN** the browser restores the selected year, filing status, entered amounts and optional estimate choices
- **AND** returns to tax basics with no calculated results or deduction eligibility confirmation
- **AND** normal validation and calculation are required before review

#### Scenario: Invalid or unsupported file
- **WHEN** a file exceeds the size limit or has an invalid format, version, field set, or input value
- **THEN** the browser rejects it with a retryable error and retains the current draft

#### Scenario: Privacy
- **WHEN** the user saves or opens a worksheet file
- **THEN** the UI discloses that the JSON contains unencrypted financial information
- **AND** neither the file nor entered amounts are sent to a server or saved automatically
- **AND** official form generation remains unavailable
