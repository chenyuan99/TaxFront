## ADDED Requirements

### Requirement: Account-specific contact drafts

TaxFront SHALL show the bilingual contact questionnaire only to a signed-in user and keep the latest edits associated with that account.

#### Scenario: Restore a draft

- **WHEN** a signed-in user opens /questionnaire
- **THEN** only that user's saved contact fields are restored, and a failed read blocks editing to avoid overwriting the draft

#### Scenario: Switch accounts

- **WHEN** the active account changes or signs out
- **THEN** the previous draft disappears and no pending edits are written under the next account

#### Scenario: Edit during a save

- **WHEN** the user edits a field while a previous draft write is in flight
- **THEN** the newest draft is saved after that write, and an older completion cannot mark newer changes saved

#### Scenario: Retry a failed save

- **WHEN** a draft write fails
- **THEN** edits remain visible and the user can retry saving them

### Requirement: Contact submission

TaxFront SHALL validate the visible personal information step and commit the contact information and its review reference together.

#### Scenario: Complete the visible step

- **WHEN** the user supplies names, a valid email and a ten-digit US phone number or 0000000000 and submits
- **THEN** the form accepts an optional WeChat ID, requests no e-file PIN and displays the reference only after the submission succeeds

#### Scenario: Correct invalid input

- **WHEN** the user submits an incomplete or invalid contact form
- **THEN** the form identifies the invalid input and creates no submission

#### Scenario: Submit during autosave

- **WHEN** the user submits while a draft is saving
- **THEN** the submission follows the earlier write and no delayed autosave can revert the submitted status
