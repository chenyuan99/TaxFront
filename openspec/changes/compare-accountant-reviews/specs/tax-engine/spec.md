## ADDED Requirements

### Requirement: Paired TY25 evaluation

The benchmark SHALL compare the unchanged standalone draft, self-review,
independent review and independent review with year-specific calculation tools.

#### Scenario: Preserve independent evidence
- **WHEN** a case and repeat begin
- **THEN** create one shared draft and expose it only to self-review and reconciliation
- **AND** use identical reviewer instructions and model limits for self-review and independent review
- **AND** give only the tool-assisted reviewer access to a fixed TY25 calculation subset
- **AND** apply the same reconciliation procedure to all three reviews before scoring any answer

#### Scenario: Measure outcomes without leaking answers
- **WHEN** all outputs for a trial have been frozen or marked unavailable
- **THEN** grade using the existing line rules and report corrections, regressions, coverage, costs and latency without returning raw amounts or model prose
- **AND** count the draft once for actual spend and once per condition for comparisons

#### Scenario: Isolate missing responses
- **WHEN** a generation fails
- **THEN** mark dependent outputs unavailable, continue independent work, retain successful scores and signal incomplete execution without automatic retries
- **AND** record safe stop reasons and usage when available

#### Scenario: Rehearse safely
- **WHEN** live generation is not explicitly requested
- **THEN** run with simulated model responses, local calculators and no provider access
