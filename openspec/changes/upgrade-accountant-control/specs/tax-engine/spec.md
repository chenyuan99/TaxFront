## ADDED Requirements

### Requirement: Comparable model upgrade

The federal experiment SHALL request Gemini 4 Carbon and retain the existing
TY25 prompt, attachments and scoring rules.

#### Scenario: Compare different models
- **WHEN** the same verified case is prepared for the upgraded control
- **THEN** the report identifies the requested model and a digest of just the prompt and attachments
- **AND** cost estimates follow supported served model versions including the previous Flash-Lite version

#### Scenario: Verify tool compatibility
- **WHEN** a maintainer explicitly requests the separate live tool check on main
- **THEN** Carbon must call a local calculation tool and return its result on a subsequent turn
- **AND** no user or benchmark data enters the check and no tool result contributes to a benchmark score

#### Scenario: Resume a contiguous set of unscored trials
- **WHEN** an operator chooses a first case for a manual live run
- **THEN** generate only that case through the last federal case once each
- **AND** on a generation failure, continue remaining trials without retrying or scoring missing answers
- **AND** report missing case and repeat identifiers and exit unsuccessfully if any trial is incomplete
