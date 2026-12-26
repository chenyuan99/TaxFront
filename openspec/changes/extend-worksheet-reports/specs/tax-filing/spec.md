## ADDED Requirements

### Requirement: Optional reviewed input appendix

The Review page SHALL include reviewed input groups in downloaded reports only after the user selects that option.

#### Scenario: Export inputs by choice

- **WHEN** the user requests a report with inputs selected
- **THEN** the report includes the active income, deduction and payment choices shown in the input recap
- **AND** an export with the option cleared contains only the estimated components, totals, scope and available payment comparison

### Requirement: Paginated draft report

Each PDF page SHALL identify the tax year, filing status, draft status and page position.

#### Scenario: Content spans multiple pages

- **WHEN** report sections exceed one page or the user includes an input appendix
- **THEN** all sections flow into the available pages in order with each entry printed once
- **AND** an input appendix begins on a fresh page

### Requirement: Local text report

Review SHALL offer a local UTF-8 text file containing the same report values and limitations as the PDF.

#### Scenario: PDF failed to load

- **WHEN** PDF generation fails and the user chooses the text download
- **THEN** the browser produces a year-specific draft text file directly from the current review
- **AND** the worksheet remains available to edit or retry
