## ADDED Requirements

### Requirement: Shared tax agent model

TaxFront SHALL use Gemini 4 Carbon for authenticated Accountant and Auditor
requests and the isolated federal control without changing extraction or chat.

#### Scenario: Dashboard generation
- **WHEN** a signed-in user requests preparation or audit
- **THEN** the selected agent requests Carbon with its own system prompt, user context and authorized tools
- **AND** the model identifier comes from server configuration and the five-turn limit still applies

#### Scenario: Standalone control
- **WHEN** a developer prepares the TY25 benchmark request
- **THEN** the model matches the production agents while the request remains free of dashboard context and tools
