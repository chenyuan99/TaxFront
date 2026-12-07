## ADDED Requirements

### Requirement: Review the presence-day thresholds
The profile SHALL show the selected year's 31-day outcome and the three-year 183-weighted-day outcome separately for valid counts.

#### Scenario: Current year threshold missed
- **WHEN** the weighted total reaches 183 but the selected year contains only 30 countable days
- **THEN** the profile displays the weighted threshold as met and the current-year threshold as unmet, keeping confirmed residency separate

### Requirement: Calendar-aware count validation
The profile SHALL identify invalid nonblank day counts using the actual year's calendar limit and withhold the result until three valid counts are entered.

#### Scenario: Common year exceeds its limit
- **WHEN** 366 days are entered for a non-leap year
- **THEN** the profile associates the year-specific correction with the input and clears the result

### Requirement: Account-isolated presence inputs
The profile SHALL bind editable profile data to the signed-in UID and discard transient day counts on account or tax-year change.

#### Scenario: Another account has no saved profile
- **WHEN** the active account changes while a previous account's read is in flight
- **THEN** the new account sees its own default or saved values and late responses cannot populate its editable profile
