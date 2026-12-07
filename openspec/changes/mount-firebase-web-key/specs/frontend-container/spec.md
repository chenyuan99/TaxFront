## ADDED Requirements

### Requirement: Compose Firebase web key delivery

The Compose frontend build SHALL pass the configured Firebase web API key to Vite through a build secret and exclude its value from Docker build arguments.

#### Scenario: Build with root environment configuration

- **WHEN** an operator sets `FIREBASE_API_KEY` in the project `.env` and builds the frontend with a fresh cache
- **THEN** the generated browser bundle includes the configured web key and the build plan has no Firebase API key argument
- **AND** the final container has no mounted build-secret file
