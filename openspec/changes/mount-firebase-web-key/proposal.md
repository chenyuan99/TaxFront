# Mount the Firebase web key during the Compose build

## Why

The Compose Dockerfile passes the Firebase web key as a build argument, which exposes its value to build metadata and triggers Sonar rule S6472.

## What Changes

Supply the existing `FIREBASE_API_KEY` setting through a BuildKit secret for the Vite build. Document cache behavior when rotating the key and exercise the Compose input path in the container smoke test.

## Impact

Affects the self-hosted frontend build. Firebase Hosting and the standalone frontend Dockerfile use separate configuration paths.
