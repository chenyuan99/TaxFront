## ADDED Requirements

### Requirement: Reliable signed-in document submission
The dashboard SHALL validate each selected document, show its individual outcome, and hand valid files to automatic extraction using their initiating account and a stable document identity.

#### Scenario: Mixed selection and repeated uploads
- **WHEN** a user selects eligible and ineligible documents together
- **THEN** each invalid file receives a reason before transfer, eligible siblings are submitted, and the picker becomes available again

#### Scenario: Interrupted handoff
- **WHEN** the transfer or document write cannot be confirmed and the same user retries in the current session
- **THEN** the dashboard resumes from the last checkpoint and verifies uncertain creation without overwriting an already processed record

#### Scenario: Account change
- **WHEN** authentication changes or the dashboard unmounts during a transfer
- **THEN** no subsequent stage starts under the new account

#### Scenario: Queued document
- **WHEN** an eligible document record has been created
- **THEN** the dashboard reports submission and provides the Jobs page for the background extraction result

#### Scenario: Drop or choose documents
- **WHEN** a signed-in user drags files over the dashboard upload area
- **THEN** it highlights the target and clears the highlight on leave or drop
- **AND** dropping files uses the same validation, per-file feedback and automatic extraction as the keyboard-accessible picker
- **AND** text and link drags do not submit documents

#### Scenario: Drop during an active batch
- **WHEN** a user drops more files while an upload is active
- **THEN** the dashboard prevents the browser from opening the files and starts no additional transfers
- **AND** both selection methods are available again after the batch finishes
