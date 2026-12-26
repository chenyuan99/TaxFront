## ADDED Requirements

### Requirement: Explicit local worksheet clearing

The worksheet SHALL require explicit confirmation before discarding in-memory entries, and SHALL offer this action throughout the entered workflow.

#### Scenario: Cancel clear

- **WHEN** a user selects Start over and then Cancel
- **THEN** all current input values, step and any displayed result remain unchanged
- **AND** focus returns to Start over

#### Scenario: Confirm clear

- **WHEN** a user selects Start over and confirms Clear worksheet
- **THEN** in-memory entries, error and result state are reset and the introduction is shown
- **AND** no downloaded files are deleted or transmitted
