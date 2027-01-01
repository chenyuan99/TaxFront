## ADDED Requirements

### Requirement: Preserve and validate federal worksheet dollar entries

The worksheet SHALL validate federal amounts before removing any commas, preserve malformed entries for correction and use the existing draft amount format and cent limits for calculations and saves.

#### Scenario: Prevent unintended amounts
- **WHEN** wages are entered as `10,000,00` or enabled federal withholding as `5,00`
- **THEN** the original entry stays visible with linked guidance and blocks step completion and draft download
- **AND** correcting the amount clears the field error

#### Scenario: Compare exact cents
- **WHEN** withholding is `1,234.56` and same-year estimated payments are `.01`
- **THEN** the comparison uses $1,234.57 before and after draft restore
- **AND** malformed estimated payments also block the preferential-income comparison

#### Scenario: Edit a grouped amount
- **WHEN** a user tabs back to a selected grouped amount and types a replacement
- **THEN** the selected digits are replaced and the replacement is used in the downloaded draft
- **AND** focusing and leaving an unedited field preserves its saved value and confirmation state

#### Scenario: Respect signed and required inputs
- **WHEN** the user enters a grouped net self-employment loss or a dependent's earned income
- **THEN** only net self-employment profit accepts a negative amount
- **AND** malformed earned income prevents transfer of a deduction estimate
- **AND** a blank required deduction still blocks review while optional blank payments count as zero
