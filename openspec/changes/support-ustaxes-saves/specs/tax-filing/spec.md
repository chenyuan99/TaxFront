## ADDED Requirements

### Requirement: Local UsTaxes compatibility
TaxFront SHALL validate a UsTaxes save in the browser, preserve its full source separately from any estimate and require explicit selection before replacing a worksheet.

#### Scenario: Review and export a historical save
- **WHEN** a user opens either repository UsTaxes sample
- **THEN** the active year and all available years are visible and the original file can be downloaded unchanged
- **AND** no unsupported year can be transferred to the engine or silently reassigned

#### Scenario: Transfer one supported year
- **WHEN** a user confirms transfer of a supported year with a recognized filing status
- **THEN** only that year's mapped totals populate a new draft with eligibility confirmations cleared
- **AND** exclusions are disclosed before confirmation and raw source fields are excluded from the draft

#### Scenario: Invalid or oversized input
- **WHEN** the source exceeds 1 MiB, lacks a referenced year or contains malformed mapped records
- **THEN** the browser rejects it without replacing the draft or transmitting any file data
- **AND** native worksheet files continue to enforce the 16 KiB limit and exact versioned fields
