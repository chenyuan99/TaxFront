## ADDED Requirements

### Requirement: Offline tax assistance
TaxFront SHALL run deterministic calculations, draft conversion and user-selected local document summaries without remote requests, credentials or hosted agents.

#### Scenario: Run locally
- **WHEN** a user requests an estimate, audit or comparison
- **THEN** the tool uses local tax core and distinguishes payment comparisons from amounts due or refunds
- **AND** a missing year, filing status or necessary confirmation cannot silently produce a draft estimate

#### Scenario: Restrict local data access
- **WHEN** a user starts stdio without a document snapshot
- **THEN** no document tools or filesystem path arguments are exposed
- **AND** a bound snapshot exposes only allowlisted aggregates and inventory for the selected year

#### Scenario: Exchange worksheet files
- **WHEN** a user explicitly converts a supported year from a validated UsTaxes save or opens a v1 or v2 draft
- **THEN** the local tool uses the browser schema, preserves the source and exports only a v2 input draft
- **AND** unknown fields in drafts, invalid years and missing UsTaxes filing status prevent conversion
