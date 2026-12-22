## ADDED Requirements

### Requirement: Accountant practice examination

The Accountant evaluation SHALL isolate subject knowledge from filing accuracy
and keep answer keys outside inference requests.

#### Scenario: Prepare practice questions
- **WHEN** the operator selects one or all IRS SEE parts
- **THEN** validate each selected set against its pin before inference
- **AND** prepare one question and four choices per request without references, keys or access to taxpayer records
- **AND** default to zero model calls

#### Scenario: Score the selected questions
- **WHEN** replaying saved choices or explicitly opting into live generation
- **THEN** score exact single-letter choices and report correct, incorrect, invalid and missing responses by part and overall
- **AND** count every selected question in the denominator and keep raw answers and keys out of reports
