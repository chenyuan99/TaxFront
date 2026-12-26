## ADDED Requirements

### Requirement: Reproducible Accountant control experiment

The experiment runner SHALL identify each standalone trial by federal case and
repeat number, keep reference answers outside model requests, and preserve the
existing grading and attribution rules.

#### Scenario: Rehearse without model access
- **WHEN** the user selects cases without enabling live inference
- **THEN** prepare verified requests without generating scores or contacting a model
- **AND** allow explicitly supplied saved responses to be graded separately as replay data

#### Scenario: Measure a live trial
- **WHEN** the user explicitly requests live trials
- **THEN** preflight all selected cases before inference and run one standalone generation per trial
- **AND** report requested and available served model identifiers, token counts, generation latency and supported cost estimates without raw responses or reference amounts
- **AND** leave unavailable measurements unknown and distinguish incomplete trials from completed evaluations
