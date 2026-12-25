## ADDED Requirements

### Requirement: Verified TaxFront skill distribution
TaxFront SHALL validate a single publishable taxfront skill and its local runtime before permitting a ClawHub release.

#### Scenario: Validate distribution without publishing
- **WHEN** a relevant pull request or validation-only run builds the distribution
- **THEN** the workflow tests the packaged CLI and stdio server with synthetic data and makes both offline ZIPs available
- **AND** it does not use publishing credentials or publish to the registry

#### Scenario: Install from the registry
- **WHEN** a user restores the staged skill's locked dependencies once
- **THEN** its CLI and stdio tools work offline with the same input contract as the standalone package
- **AND** the registry payload excludes binary dependencies, samples and unrelated skills

#### Scenario: Publish a reviewed version
- **WHEN** a maintainer requests publication on main or enables automatic release and merges a version bump
- **THEN** only a validated taxfront package with an explicit semantic version can be published
- **AND** an absent token or failed validation prevents publication
