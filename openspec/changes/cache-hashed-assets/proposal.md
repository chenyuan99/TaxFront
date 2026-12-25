# Proposal

## Why

Firebase Hosting currently revalidates cached bundles after an hour. Vite changes each asset URL when its content changes, so frequent checks add latency to repeat visits and PDF reviews.

## What Changes

Serve hashed JavaScript, CSS and WebAssembly with a one-year immutable cache policy on Firebase Hosting and both Nginx frontends. Preserve the update paths for HTML, service workers and files with stable names.

## Capabilities

### New Capabilities

- `frontend-hosting` covers HTTP caching of versioned frontend assets.

### Modified Capabilities

None.

## Impact

Hosting configuration and regression checks only. No change to PDF processing, application dependencies or user data.
