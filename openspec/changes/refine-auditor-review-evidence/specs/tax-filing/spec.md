## ADDED Requirements

### Requirement: Independent Schedule B threshold evidence

The auditor SHALL evaluate the extracted interest and ordinary dividend thresholds independently for the supported review year and SHALL distinguish possible filing requirements from a verified return determination.

#### Scenario: Separate categories beneath threshold
- **WHEN** interest and ordinary dividends each total at most $1,500 even if their sum exceeds $1,500
- **THEN** no threshold-based Schedule B review item is emitted

#### Scenario: Either category exceeds threshold
- **WHEN** either extracted interest or ordinary dividends exceed $1,500
- **THEN** emit a review item with extracted amounts, the official instructions, and a note that other criteria and adjustments may apply

### Requirement: Federal W-2 extraction evidence

The auditor SHALL distinguish valid extracted zero values from unavailable or malformed data and SHALL NOT treat absence of a state wage field as a federal extraction failure.

#### Scenario: Valid zero or legacy aliases
- **WHEN** the extracted W-2 has valid wage, withholding and employer identifier values, including zero monetary amounts or supported aliases
- **THEN** there is no missing federal extraction field item

#### Scenario: Extraction gap
- **WHEN** a federal extraction field is absent or malformed
- **THEN** a source-document verification item is emitted instead of a legal noncompliance claim

#### Scenario: Repeated employer identifier
- **WHEN** multiple W-2s have the same employer EIN
- **THEN** emit a low-priority verification item and do not assert duplicate income

### Requirement: Validated checklist review priority

The auditor SHALL validate structured findings input before scoring and SHALL label the score as a local review-priority heuristic, not an IRS audit probability.

#### Scenario: Malformed findings
- **WHEN** the input is malformed JSON, has invalid finding arrays or contains invalid severity values
- **THEN** the scoring tool returns a structured error with no score

#### Scenario: Valid findings
- **WHEN** the input contains valid findings or explicit empty findings
- **THEN** the existing weighted score and tier are returned with a disclaimer that no compliance or audit determination is made

### Requirement: Audit guide context

The Auditor SHALL use IRS Audit Techniques Guides only as evidence-review
references within the supported federal year.

#### Scenario: Evidence suggests a guide
- **WHEN** a matching document supports a guide-specific question
- **THEN** the Auditor context directs the reviewer to identify the document, dated source and record to verify without changing the tool score

#### Scenario: Unsupported inference
- **WHEN** records do not establish the guide's relevance
- **THEN** the context directs the reviewer to omit the guide and avoid any inference about audit selection or noncompliance
