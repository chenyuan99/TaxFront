## ADDED Requirements

### Requirement: Accountant error attribution

The TY2025 federal harness SHALL assign each strict mismatch one diagnostic
category without changing the 19 targets or the existing strict and lenient scores.

#### Scenario: Distinguish an arithmetic error from its consequences
- **WHEN** a reported subtotal violates a checkable form equation and later incorrect lines correctly use that subtotal
- **THEN** identify the inconsistent calculation and trace the downstream misses to it
- **AND** count the originating line once per return

#### Scenario: Avoid unsupported conclusions
- **WHEN** the response has a formatting problem or lacks evidence for an equation
- **THEN** separate output format failures, review hypotheses and unresolved errors
- **AND** a matching fallback zero remains a format diagnostic outside the mismatch counts

#### Scenario: Replay a saved answer
- **WHEN** a developer replays a saved response against verified federal fixtures
- **THEN** apply the same grading and diagnostics without invoking a model
- **AND** report only line identifiers, statuses, counts, digests and metadata without raw answers or tax amounts
