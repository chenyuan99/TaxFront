## Why

Independent sign-in observers can update screens at different times. Chat and the accountant dashboard can also retain local state when someone switches accounts.

## What Changes

- Share one Firebase Auth observer across the Firebase application and remove `react-firebase-hooks`.
- Wait for session restoration before rendering routes and clear account-specific chat and dashboard state on account changes.

## Capabilities

### New Capabilities

- `web-session` defines how screens respond to sign-in and account changes.

## Impact

Frontend only. The public calculator and worksheet still load independently of Firebase. Backend authorization, write guards and saved data stay unchanged.
