## ADDED Requirements

### Requirement: Consistent account state

Firebase-backed screens SHALL use the same resolved sign-in state and discard the previous account's chat and dashboard state when the account changes.

#### Scenario: Session restoration

- **WHEN** Firebase is still restoring a session
- **THEN** the app waits before showing either the sign-in screen or account content

#### Scenario: Account switch

- **WHEN** the signed-in user changes to a different account
- **THEN** the app shows the new user's dashboard with a fresh chat and no previous client search

#### Scenario: Sign-out

- **WHEN** the user signs out on a dashboard
- **THEN** the sign-in screen replaces the dashboard and the previous user's chat is cleared

#### Scenario: Sign-in check fails

- **WHEN** the auth observer reports an error
- **THEN** the app hides account content and reports that it could not check sign-in status
