## Why

The signed-in notification bell silently mixes lost connections with empty inboxes, retains old content across some account transitions, and offers limited control over recent unread notifications.

## What Changes

- Scope live state to the authenticated account and expose listener retry.
- Filter the recent feed to unread and show bulk read errors and pending state.
- Add accessible disclosure state and Escape dismissal.

## Capabilities

### New Capabilities
- `notification-inbox`: review recent backend notifications in the signed-in navigation.

## Impact

NotificationBell, its component tests, and the document-processing reference.
