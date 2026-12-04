## ADDED Requirements

### Requirement: Local guided tax worksheet

TaxFront SHALL offer a public guided worksheet at /start, independently loaded
from the authenticated application, using the existing WASM calculation engine.

#### Scenario: Start without an account
- **WHEN** a visitor opens the worksheet
- **THEN** the visitor can view supported estimates and start without signing in or uploading documents
- **AND** worksheet values remain in browser memory and are not submitted to a calculation service

#### Scenario: Prepare and review an ordinary estimate
- **WHEN** a user selects a supported year/status and enters ordinary income, adjustments, a confirmed base or independently entered deduction, and optional NJ taxable income
- **THEN** the worksheet estimates federal ordinary income tax, ordinary Schedule SE and optionally NJ rate-schedule tax using the shared WASM engine
- **AND** the deductible half of SE tax is subtracted once in the estimated federal AGI
- **AND** NJ taxable income is independent of federal taxable income

#### Scenario: Validate and revise
- **WHEN** amounts are invalid, deduction eligibility is unconfirmed, or required NJ income is missing
- **THEN** advancement is blocked with a helpful error
- **AND** navigating back preserves fields and clears the previous review
- **AND** starting over clears the draft

#### Scenario: Calculation limitations
- **WHEN** the user views the introduction or review
- **THEN** the worksheet identifies supported income and excluded tax rules
- **AND** the result is labeled an estimate and not a completed or submitted return
- **AND** no personal identifiers are collected
