## ADDED Requirements

### Requirement: Accessible completed-step navigation

The worksheet SHALL allow returning directly to a previous completed step without skipping subsequent validation.

#### Scenario: Navigate to earlier step

- **WHEN** a user activates an earlier completed step in the progress list
- **THEN** the selected step is displayed and its heading receives focus
- **AND** any previously calculated result is discarded

#### Scenario: Revalidate edits

- **WHEN** a user edits an earlier amount and attempts to return to review
- **THEN** normal step validation runs and invalid input blocks progression
- **AND** a complete valid sequence recalculates before showing an estimate
