## ADDED Requirements

### Requirement: Structured dashboard reports

The authenticated dashboard agents SHALL return a shared, validated report and
render the existing human-readable response from that report.

#### Scenario: Consume one or both reports
- **WHEN** a single-agent or combined dashboard request succeeds
- **THEN** each agent returns a versioned report with a server-assigned role, summary, findings, actions, limitations and disclaimer
- **AND** the single-agent response retains its output string and the combined response retains separate accountant and auditor strings

#### Scenario: Keep checklist evidence independent
- **WHEN** the Auditor has cross-form warnings
- **THEN** the Auditor report includes the server-generated checklist with the document names or profile context and renders it once in the text
- **AND** the model cannot supply the checklist or assign its own role

#### Scenario: Reject an invalid report
- **WHEN** a response is missing, malformed, unbounded or contains an unexpected field
- **THEN** the callable fails with a generic error and does not return partial results, raw provider text or diagnostics
