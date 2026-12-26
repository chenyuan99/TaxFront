## ADDED Requirements

### Requirement: Offline form checks

The local skill SHALL distinguish ordinary estimates from supported whole-dollar form calculations, require explicit method inputs and flag conflicting evidence before using it.

#### Scenario: Look up ordinary tax
- **WHEN** the caller selects ordinary table tax for a supported 2024 or 2025 Form 1040 taxable amount below $100,000
- **THEN** the tool returns the applicable IRS table tax in cents and the ordinary tax estimator retains its original schedule result
- **AND** fractional dollars, unsupported years and amounts outside the table are rejected

#### Scenario: Check eligible preferential income
- **WHEN** the caller selects the qualified dividends and capital gain worksheet with confirmed eligible dividends and reconciled Schedule D lines 15 and 16
- **THEN** the tool uses the smaller positive gain, applies the table to the remaining taxable income, and caps the result at table tax on all taxable income
- **AND** the skill flags conflicts between holding dates and term labels and requests clarification before relying on uncertain classifications

#### Scenario: Compute a New York household credit
- **WHEN** an eligible full-year 2025 IT-201 filer supplies a supported status, household credit federal AGI, item C and item H dependent count
- **THEN** the tool uses the appropriate table, counts both spouses for joint returns and returns the line 40 credit before the line 44 floor
- **AND** item C dependency disallows the credit and unsupported separate returns or incomplete inputs cannot produce a lookup

#### Scenario: Reconcile supporting evidence
- **WHEN** form inputs or household eligibility differ between sources or years
- **THEN** the skill requests current evidence, checks each person's exemptions separately, and recomputes dependent lines after a correction

#### Scenario: Preserve an entered business loss
- **WHEN** the caller supplies negative net profit in cents and nonnegative covered wages
- **THEN** the self-employment tool reports zero ordinary SE tax and the federal estimate includes the signed amount once
- **AND** covered wages still reject negative inputs

#### Scenario: Separate New York state tax from credits
- **WHEN** a 2025 IT-201 filer has New York AGI of $107,650 or less and whole-dollar taxable income below $65,000
- **THEN** the tool returns the line 39 state table result for the selected status before credits
- **AND** higher incomes and unsupported years are rejected instead of extending the table
