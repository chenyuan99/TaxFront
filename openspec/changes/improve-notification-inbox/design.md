## Decisions

Key the subscriber component by UID. Firestore listeners deliver snapshots asynchronously, so retired listeners ignore subsequent callbacks. Retry reopens the same account query.

Derive unread rows from the current bounded snapshot. The existing Firestore batch marks only unread rows in that snapshot. Keep write feedback distinct from listener errors and defer read count changes to the live feed.

Use a native disclosure button and labelled panel; closing with Escape restores trigger focus.
