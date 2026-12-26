## ADDED Requirements

### Requirement: Optional account worksheet copy
TaxFront SHALL keep worksheet import, editing, calculation and download local and offer separate explicit account actions only to signed-in users.

#### Scenario: Save an account copy
- **WHEN** a signed-in user previews the exact draft inputs and confirms Save to TaxFront
- **THEN** the service validates the input-only schema and replaces only that user's draft for that year
- **AND** the original save, documents, identifiers from the file, calculated results and eligibility confirmations are excluded

#### Scenario: Open or delete a saved copy
- **WHEN** the signed-in user explicitly opens or confirms deletion for a supported year
- **THEN** the service reads or deletes only that account's copy for that year
- **AND** opening requires normal validation and fresh eligibility confirmation

#### Scenario: Reject or cancel
- **WHEN** the user cancels, edits the previewed inputs, loses authentication, switches accounts or submits invalid data
- **THEN** no pending preview is saved and a failed operation leaves local inputs intact
