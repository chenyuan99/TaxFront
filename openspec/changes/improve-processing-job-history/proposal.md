## Why
A failed Jobs subscription looks like an empty account, changing accounts can leave the previous selection visible, and an open detail view retains the snapshot from the time it was opened.

## What Changes
Add a live status filter (#142), partition and reconnect the feed per signed-in account (#143), and display current job details by ID (#144).

## Impact
Only the Jobs page's rendering and subscription lifecycle change. The existing backend-owned Firestore jobs and notifications keep their existing shape.
