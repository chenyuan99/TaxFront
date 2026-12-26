## Why

The old develop branch has a single personal information step. It requires an invisible filing PIN, can lose edits during a save and attempts to log contact details. It also predates the current Firebase shell and Functions backend.

## What Changes

- Expose the English and Chinese contact questionnaire through the signed-in profile and /questionnaire. Validate only the five visible fields and show a completion reference.
- Restore the current account's contact draft and serialize saves with explicit pending and failure feedback. Submit the contact record and review reference in one Firestore batch.
- Keep the current chat and deployment workflows. Run frontend and Functions checks for develop as well as the existing targets.

## Impact

Only the contact step existed on develop. This change does not implement e-filing, banking, document export or a new chat provider. It retains the taxQuestionnaires and questionnaireSubmissions paths. The deployment must enforce owner access to drafts and restrict review records to authorized users in its Firestore rules.
