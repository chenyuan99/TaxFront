## ADDED Requirements

### Requirement: Account-specific live notices

The notification bell SHALL show recent notices for the active account and allow reconnection after a listener failure.

#### Scenario: Account changes
- **WHEN** a user switches accounts while notices are visible
- **THEN** previous rows and panel state are discarded and late updates from the previous subscription are ignored

#### Scenario: Listener fails
- **WHEN** the current notification subscription fails
- **THEN** the bell shows an error and allows the user to retry the current account’s subscription

### Requirement: Recent unread notices

The bell SHALL allow filtering to unread notices in the bounded feed and communicate a pending or failed bulk read update.

#### Scenario: Reviewing unread notices
- **WHEN** a user selects Unread only
- **THEN** read notices are hidden and an empty unread filter is distinguishable from a loading feed

#### Scenario: Marking notices read
- **WHEN** a bulk mark fails
- **THEN** the user can see the error and repeat the action on the current feed

### Requirement: Accessible notification disclosure

The trigger SHALL expose its expanded state and associate the open panel with the trigger.

#### Scenario: Keyboard dismissal
- **WHEN** focus is inside the open disclosure and the user presses Escape
- **THEN** the panel closes and keyboard focus returns to the bell
