## ADDED Requirements

### Requirement: Canonical extraction types
The extractor SHALL canonicalize complete supported form labels, and the summary SHALL prefer the extracted label over the legacy type.
#### Scenario: MIME on processed or pending record
- **WHEN** a document has extracted label W-2 and MIME type application/pdf
- **THEN** the summary counts W-2 and groups a MIME-only record as unknown

### Requirement: Typed form evidence
The extraction prompt and parser SHALL share a form-specific catalog of monetary and text fields.
#### Scenario: Mixed field types
- **WHEN** a source response contains a valid zero amount, text identifier and unexpected nested field
- **THEN** preserve the amount and identifier, discard the unexpected field, and report one discarded field

### Requirement: Partial extraction review
The extractor SHALL record deterministic review reasons for unknown forms, unknown years, discarded fields and empty results on forms that expect evidence.
#### Scenario: Identification-only form
- **WHEN** a Schedule-SE or 8843 is identified for a known year with no extracted fields
- **THEN** its empty payload does not produce a missing-field reason

### Requirement: Extraction provenance in document retrieval
The Functions extractor SHALL store its model identifier and schema version with each new successful result and the document tools SHALL make this evidence visible to the requesting owner.
#### Scenario: Mixed record generations
- **WHEN** an authorized user retrieves newly extracted documents alongside historical records
- **THEN** new documents include the recorded provenance and review reasons, and records lacking provenance retain their original fields without an inferred extraction source
