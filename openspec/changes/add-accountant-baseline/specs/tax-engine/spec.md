## ADDED Requirements

### Requirement: Isolated Accountant benchmark
The Accountant benchmark SHALL use the pinned TY2025 federal TaxCalcBench prompt,
the case questionnaire and its PDFs without user context, preparation tools or answer keys.

#### Scenario: Prepare a benchmark request
- **WHEN** a developer selects a verified federal case without opting into live inference
- **THEN** the harness constructs the Accountant request using sorted PDF attachments and the original questionnaire
- **AND** it makes no model call and reports no accuracy

#### Scenario: Unsupported or modified input
- **WHEN** a case is outside the pinned federal roster or a required file fails verification
- **THEN** the harness rejects the evaluation before generation

#### Scenario: Grade a completed response
- **WHEN** the developer explicitly runs the baseline with a configured provider
- **THEN** each response is evaluated against all 19 federal labels with exact and within-five-dollar scores
- **AND** missing, duplicate and invalid values are visible even where a fallback zero matches

#### Scenario: Normal preparation
- **WHEN** the signed-in dashboard invokes the Accountant
- **THEN** it continues to use the existing preparation prompt, authorized tools and user context
