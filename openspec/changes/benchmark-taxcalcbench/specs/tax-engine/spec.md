## ADDED Requirements

### Requirement: Federal TaxCalcBench baseline

The benchmark SHALL evaluate the frontend's pinned TaxFront Core on verified TY24
questionnaires and report the scope and exactness of supported Form 1040 amounts.

#### Scenario: Repeat an evaluation
- **WHEN** a developer runs the benchmark on the pinned corpus
- **THEN** it calculates from questionnaire facts alone before comparing against explicit XML amounts
- **AND** a baseline check detects changes in case-level results or engine identity

#### Scenario: Incomplete coverage
- **WHEN** a target lacks a reference, has a known input limitation or exceeds engine scope
- **THEN** it remains visible outside the exact and different counts
- **AND** wage input checks and cases without scores cannot inflate engine matches

#### Scenario: Invalid inputs
- **WHEN** the adapter, roster or fixture checksums differ from the pinned inputs
- **THEN** the offline evaluation fails before invoking the estimate
