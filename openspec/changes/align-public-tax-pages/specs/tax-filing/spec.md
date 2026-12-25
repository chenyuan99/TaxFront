## ADDED Requirements

### Requirement: Consistent public tax pages

TaxFront SHALL present the browser tools with the homepage visual style and direct, accessible navigation while keeping public estimates independent of authentication.

#### Scenario: Choose a browser tool
- **WHEN** a visitor opens /calculator or /start
- **THEN** the header links home, marks the current tool, and provides access to the other tool, forms, dashboard and sign-in
- **AND** the page displays the homepage heading and action styles without loading Firebase

#### Scenario: Start a worksheet or a quick calculation
- **WHEN** a visitor opens the worksheet introduction
- **THEN** the visitor can start locally, open a saved file or switch to the quick calculator
- **AND** the introductory photo and feature section give way to the active step on start

#### Scenario: Reach either estimate on a narrow screen
- **WHEN** a visitor opens the calculator on a phone
- **THEN** income tax and self-employment links target their respective forms and the controls fit the viewport
