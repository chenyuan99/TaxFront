# Publish the TaxFront skill

## Why

The source skill requires a build, and its offline ZIP contains binary dependencies. Users need a tested ClawHub distribution that restores the same local runtime without a TaxFront service.

## What Changes

- Validate the existing skill and its runtime on pull requests and manual runs.
- Build a text-only ClawHub directory from selected files, with a locked one-time dependency install. Keep self-contained ZIPs as downloadable CI artifacts.
- Support explicit publication from main and opt-in publication on version bumps. Never publish from untrusted PRs.

## Impact

Only distribution changes. No tax rules, user data, account access, agent services or worksheet schemas change.
