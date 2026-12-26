## ADDED Requirements

### Requirement: Connect one account
The extension SHALL accept a grant only for a pending request approved on the signed-in TaxFront page and SHALL let the user disconnect.

#### Scenario: Approved connection
- **WHEN** the signed-in owner approves a pending connection
- **THEN** the callable signs a custom token for that owner using the dedicated signer in the deployed project
- **AND** a signing failure returns no token and never falls back to signing as the runtime account

#### Scenario: Unsolicited grant
- **WHEN** a grant arrives from another origin, frame or tab, or has expired or already been used
- **THEN** no credentials are exchanged

#### Scenario: Disconnect
- **WHEN** the user disconnects
- **THEN** local credentials, session data, alarms, badges and notifications are removed and a new connection is required before capture

### Requirement: Explicit capture
The companion SHALL submit only explicitly selected HTTPS documents to the connected account.

#### Scenario: Supported file
- **WHEN** a user sends a PDF, JPEG or PNG of up to 10 MiB from the popup or a context menu
- **THEN** Storage receives the file and owner metadata and a pending taxDocuments row starts normal processing

#### Scenario: Invalid response
- **WHEN** the target is inaccessible, redirected, oversized, empty, HTML or inconsistent with the declared format
- **THEN** capture stops before upload and the user gets feedback

### Requirement: Processing awareness
The companion SHALL show recent activity and totals and poll for processing results without an open web app.

#### Scenario: New outcome
- **WHEN** the alarm finds a new completion or failure
- **THEN** Chrome displays a generic outcome linking to Jobs and the next poll skips that notification

#### Scenario: Popup
- **WHEN** a connected user opens the popup
- **THEN** it shows document, unread and in-flight counts, links to TaxFront and a configurable polling interval
