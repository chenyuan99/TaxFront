## Why

Filers need a way to ask about a record without uploading it or sending their names and exact amounts to a remote model. A role or form category alone can lose the point of a question.

## What Changes

- Add an authenticated Private Mode beside the standard dashboard.
- Use Chrome Gemini Nano to identify names locally and show a read-only preview with random aliases.
- Allow explicit cloud analysis of just that preview or a local answer. Clear the review on exit.

## Capabilities

### New Capabilities

- `private-review` covers local preparation, disclosure approval and answer display.

### Modified Capabilities

None. Standard document uploads and combined analysis remain available.

## Impact

The browser needs the Chrome Prompt API. A dedicated callable validates the limited tax vocabulary, with no saved document access. Pseudonyms leave contextual clues and the model can still make mistakes.
