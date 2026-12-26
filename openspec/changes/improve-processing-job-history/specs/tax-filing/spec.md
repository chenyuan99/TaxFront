## ADDED Requirements

### Requirement: Live processing history filter
The Jobs page SHALL filter the current user's ordered job snapshots by status.

#### Scenario: A processing job completes
- **WHEN** the processing filter is active and the only processing job completes
- **THEN** the filtered list shows an empty match message while the completed row remains available under all statuses

### Requirement: Account-scoped loading and recovery
The Jobs page SHALL release obsolete subscriptions, clear account-specific view state and allow a failed listener to be reconnected.

#### Scenario: A listener fails
- **WHEN** the current subscription reports an error
- **THEN** the page offers to reconnect the feed for the same account

#### Scenario: Account changes with open details
- **WHEN** the signed-in user changes or signs out
- **THEN** prior job names and expanded details disappear and obsolete callbacks cannot restore them

### Requirement: Current job details
The Jobs page SHALL display expanded details from the latest job snapshot.

#### Scenario: Expanded job finishes extracting
- **WHEN** an expanded job receives a completion result
- **THEN** the current status and available extraction fields appear without reopening details

#### Scenario: Dismiss details
- **WHEN** the user presses Escape on the expanded disclosure button or the record disappears
- **THEN** the details close
