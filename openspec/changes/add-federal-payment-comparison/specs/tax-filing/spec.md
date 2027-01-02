## ADDED Requirements

### Requirement: Optional federal payment comparison

The local worksheet SHALL compare explicitly confirmed, same-year federal income-tax withholding and estimated payments against included ordinary federal income and self-employment tax only, using exact cents.

#### Scenario: Comparison enabled
- **WHEN** the user opts in and provides valid amounts
- **THEN** Review and draft PDF show total federal payments and the excess or shortfall against included federal tax
- **AND** state tax is excluded from the comparison and combined estimated tax remains unchanged

#### Scenario: Disabled or changed year
- **WHEN** the comparison is not enabled or the tax year changes
- **THEN** no payment comparison is displayed until explicitly enabled for the selected year

#### Scenario: Invalid amount
- **WHEN** an enabled payment field is negative, malformed, or outside supported cent range
- **THEN** the worksheet blocks review with an error

#### Scenario: Limited scope
- **WHEN** the comparison is shown
- **THEN** it is labeled a comparison of included components, not an actual refund or tax due
- **AND** credits, penalties and other taxes are excluded, and only an explicitly entered prior-year overpayment applied to the selected year counts toward estimated payments
- **AND** input stays in browser memory and is never uploaded
