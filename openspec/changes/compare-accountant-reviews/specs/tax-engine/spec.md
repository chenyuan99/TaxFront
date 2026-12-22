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

#### Scenario: Run with a user-owned Codex CLI
- **WHEN** the operator selects a Codex backend and specific cases
- **THEN** require local model availability or ChatGPT login, omit API secrets from the child environment and fail closed on configuration errors
- **AND** run stages in separate ephemeral sessions without shell or search, distinguishing extracted text from PDF input and leaving API pricing unset

#### Scenario: Provide local calculators
- **WHEN** Codex connects to the TaxFront stdio MCP server
- **THEN** advertise only the three fixed-year calculators and validate inputs before local calculation
- **AND** never expose tax files, grading data, account access or an inference endpoint

#### Scenario: Separate review and reconciliation
- **WHEN** a reviewer generates a proposal
- **THEN** after freezing the group, compare the proposal to the draft and to its own Manager output separately, even if reconciliation failed
- **AND** keep raw proposals in memory only and require no extra inference
