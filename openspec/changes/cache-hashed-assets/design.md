# Design

## Context

The deployed frontend and two container images serve the same Vite asset names. Firebase evaluates header patterns against the requested path before SPA rewrites.

## Goals / Non-Goals

Reuse immutable bundles across sessions. Leave browser eviction, service worker logic, lazy loading and user documents unchanged.

## Decisions

Match the Vite filename suffix of a dash and eight URL-safe hash characters under /assets/. Scope the rule to JS, CSS and WASM. Keep that directory out of Firebase's SPA fallback so a retired bundle URL cannot cache the entry page as a successful script response. The Hosting emulator also attaches matching headers to 404 responses, so generate an exact list of existing assets for each Firebase deployment. Use explicit file checks in the Nginx locations.

## Risks / Trade-offs

The naming convention is the caching contract. Reserve /assets/ for build output and test against the real filenames on each build. A new Vite naming scheme requires revisiting the rules.
