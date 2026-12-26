# Spec Delta

## Purpose

Allow repeat visitors to reuse downloaded frontend bundles while retaining the ability to discover a new deployment.

## ADDED Requirements

### Requirement: Immutable build assets

Firebase Hosting and both frontend containers SHALL serve content-hashed JavaScript, CSS and WebAssembly assets with `Cache-Control: public, max-age=31536000, immutable` and reserve that policy for those versioned resources.

#### Scenario: Browser requests a versioned bundle

- **WHEN** the browser requests an existing hashed JS, CSS or WASM file under /assets/
- **THEN** the response allows one year of immutable caching, including for workers and lazy imports

#### Scenario: Browser discovers a new release

- **WHEN** a client requests the entry page, an application route, service worker, manifest or unversioned file
- **THEN** the response does not carry the immutable directive

#### Scenario: A stale page refers to a retired bundle

- **WHEN** a hashed asset URL has no corresponding file
- **THEN** the deployment returns a 404 without the immutable directive
