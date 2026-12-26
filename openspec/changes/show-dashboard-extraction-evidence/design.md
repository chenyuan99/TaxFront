## Decisions

The frontend reads the current caller's bounded document list and summary through the Firebase callable SDK. Each signed-in user gets a separate dashboard instance so state and late reads from the previous account stay isolated.

Processing status and review flags convey different information. The filter operates on processed uploads with reason codes and recomputes from the current list. Readers can compare scalar values and optional metadata with their source. Native details/summary keeps potentially sensitive values collapsed initially. Legacy records stay in the full list.
