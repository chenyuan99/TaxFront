## Decisions
Use the existing Firebase client and document-created trigger. Process a selection sequentially so a large batch has at most one active upload. Retain the File and storage checkpoint only while an attempt needs retry. Use a new random ID for each intentional selection; equal names do not imply duplicate documents.

Capture the initiating owner before the first await and check that owner and component lifetime before each subsequent Firebase stage. An interrupted handoff can leave uploaded bytes without a Firestore record. Retrying in the same mounted dashboard reuses those bytes; navigation or sign-out loses the in-memory checkpoint. Do not automatically delete an object after an ambiguous Firestore result because its record may already have triggered extraction.

After an uncertain write, read the same record from the server. If its owner and URL match, report success without changing extracted fields or processing status. A failed verification remains retryable; only a confirmed missing record is written again. The browser reports submission, while Jobs supplies the extraction outcome.

## Document selection

Use a styled label and a keyboard-accessible native multiple file input. Highlight the label only for file drags and prevent the browser from opening dropped files. Clear feedback on leave and drop. Read files synchronously and pass both input methods to one selection handler. An active batch holds the existing lock for both paths. No new uploader, dependency, storage location or automatic retry is needed.
