## ADDED Requirements

### Requirement: Offline Harbor skill controls

The evaluation harness SHALL generate ten isolated synthetic tasks against the packaged TaxFront skill and validate exact per-task results without model inference.

#### Scenario: Validate a package

- **WHEN** the pilot runs in CI
- **THEN** each task exposes the packaged skill and local stdio server in a network-disabled sandbox
- **AND** each Oracle solution uses the local CLI or MCP and earns one while each Nop trial earns zero
- **AND** missing, duplicate, unexpected or failed trials fail validation

#### Scenario: Reject invalid output

- **WHEN** a submission omits the answer, contains malformed JSON, disagrees with the expected typed fields, adds a file or modifies an original input
- **THEN** the verifier returns zero without printing the submission or input
