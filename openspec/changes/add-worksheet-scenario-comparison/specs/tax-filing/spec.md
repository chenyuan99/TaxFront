## ADDED Requirements

### Requirement: Session-only comparison baseline

The browser worksheet SHALL let the user pin, replace and remove one completed estimate and SHALL retain that baseline through edits.

#### Scenario: Calculate an alternative

- **WHEN** the user pins an estimate, edits a value and calculates again
- **THEN** the review compares the pinned estimate against the recalculated result

#### Scenario: Clear or restore a worksheet

- **WHEN** the user clears the worksheet, successfully opens a worksheet file or leaves the route
- **THEN** the prior baseline is discarded
- **AND** the baseline is excluded from exports and persistent storage

### Requirement: Comparable estimate changes

The comparison SHALL identify both tax years and filing statuses and show current minus baseline in integer cents for comparable components.

#### Scenario: Optional components differ

- **WHEN** one scenario omits a component
- **THEN** its missing side is identified and the difference is unavailable
- **AND** combined totals with different state coverage have no delta

#### Scenario: Federal payment position crosses zero

- **WHEN** payments net of included federal tax change between a shortfall and excess
- **THEN** the comparison preserves both signs and their exact difference

### Requirement: Changed active inputs

The comparison SHALL show the previous and current reviewed value for each changed active input and identify matching scenarios.

#### Scenario: Compare changed entries

- **WHEN** an estimate is recomputed after editing worksheet inputs
- **THEN** the changed input list shows each differing reviewed value, including optional fields appearing or disappearing
- **AND** historical values of inactive fields remain hidden
