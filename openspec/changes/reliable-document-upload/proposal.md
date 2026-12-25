## Why
The dashboard leaves the file picker disabled after the first attempt, does not validate a selection before transfer, and offers a manual processing action even though the backend already reacts to a new document. A failed record acknowledgement can make it unclear whether another upload is safe.

## What Changes
- Validate each selected file and give it its own outcome.
- Hand off each eligible file with a stable owner, object path and document ID.
- Resume failed handoffs from their in-memory checkpoint and direct users to live processing Jobs.

## Impact
Affected specs: tax-filing. Affected code: signed-in dashboard file picker, Storage upload and Firestore record creation. Existing processing triggers and record readers continue to operate.

## Dashboard drop area
Restore a visible, full-width drop area in the signed-in dashboard. Accept files by drag and drop, keyboard or native picker and retain the existing per-file validation, extraction and retry flow.
