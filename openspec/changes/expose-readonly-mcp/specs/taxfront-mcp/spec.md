## ADDED Requirements

### Requirement: Public calculation tools
TaxFront SHALL provide only deterministic Tax Core estimates on the public MCP endpoint.

#### Scenario: Calculate or compare
- **WHEN** a caller supplies supported years, statuses and amounts in cents
- **THEN** TaxFront uses the pinned engine for federal, NJ or self-employment estimates and reports limitations without account reads

#### Scenario: Unsupported arguments
- **WHEN** a request includes extra fields, invalid amounts or an unsupported year
- **THEN** the server returns a tool error without disclosing private details

### Requirement: Authorize account reads
TaxFront SHALL require explicit consent from a verified Firebase user for a read-only, audience-bound authorization code grant with S256 PKCE.

#### Scenario: Connect
- **WHEN** the signed-in owner approves a recognized client with a permitted callback
- **THEN** that client can redeem the code once with its matching verifier for up to 15 minutes of read access

#### Scenario: Refuse unauthorized access
- **WHEN** a grant is absent, expired, revoked, reused as a code or supplied for a different client or resource
- **THEN** the server rejects the request without reading tax documents

### Requirement: Account data minimization
TaxFront SHALL limit MCP account results to the verified owner's requested tax year, canonical form metadata and aggregated income and withholding.

#### Scenario: Mixed records
- **WHEN** the account contains unprocessed forms, other years or arbitrary extracted text
- **THEN** only same-year metadata and processed aggregate amounts appear, with incomplete coverage identified and no raw text, files, identifiers or paths

### Requirement: TaxFront skill
TaxFront SHALL package a discoverable skill that distinguishes anonymous estimates from authorized account reads.

#### Scenario: User wants a hypothetical
- **WHEN** the user requests only a scenario comparison
- **THEN** the skill uses public calculation tools without requesting access to their documents

#### Scenario: Optional Accountant and Auditor workflow
- **WHEN** a user asks for a combined estimate and review
- **THEN** the skill directs the current assistant to draft, check original evidence and reconcile supported differences, identify self-review and avoid hosted agent calls
