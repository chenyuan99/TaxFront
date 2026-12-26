## ADDED Requirements

### Requirement: Browser-local worksheet PDF export

The worksheet SHALL allow a user to download a locally generated draft PDF of
the current calculated review using the Rust/WASM PDF Oxide library.

#### Scenario: Download reviewed estimate
- **WHEN** the user selects Download draft worksheet PDF on Review
- **THEN** the browser loads the PDF engine on demand and creates a PDF with the selected year, filing status, review amounts, combined estimate and limitations
- **AND** the document is prominently labeled DRAFT - NOT FOR FILING
- **AND** no input or output is sent to a server
- **AND** the report contains no NJ estimate unless included in Review

#### Scenario: PDF engine unavailable
- **WHEN** the PDF engine cannot be loaded or the report cannot be generated
- **THEN** the worksheet retains the estimate and shows a retryable error

#### Scenario: Official form interoperability
- **WHEN** regression tests fill synthetic text field values on both pages of the blank IRS 2025 Form 1040
- **THEN** the saved PDF preserves both pages and values and the source remains unchanged
- **AND** no populated official form download is exposed until its field mappings and appearances are verified
