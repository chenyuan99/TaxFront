## Design
Key the history component by authenticated UID so React discards per-account view state at the same transition that changes accounts. Clean up the previous listener and ignore callbacks after cleanup. Retry replaces the subscription for the active user.

Filter the ordered snapshot locally. Keep only an expanded job ID and derive its display from the latest matching row. Use an inline disclosure so the control remains in keyboard focus while live details update.
