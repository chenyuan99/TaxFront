## ADDED Requirements

### Requirement: Independent SDK candidate and release verification

CI SHALL verify the development SDK against current sources and the published v0.3.0 SDK against its release sources and both consumer lockfiles.

#### Scenario: SDK loader change after publication

- **WHEN** a pull request changes a loader in the development SDK
- **THEN** CI packs and smoke-tests the separately versioned candidate and checks every archive member against its build
- **AND** CI reproduces v0.3.0 from the npm release commit, checks its SHA-512 against both consumer locks, and supplies only the verified v0.3.0 archive to the v0.3.0 npm publisher
