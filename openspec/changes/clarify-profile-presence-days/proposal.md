## Why

The Profile gives a combined result without indicating which threshold was missed, silently suppresses invalid day counts, and can retain a prior account's form while asynchronously loading another.

## What Changes

Expose both day-count thresholds, explain calendar-year limits, and isolate Profile state by authenticated UID. Trace a mounted threshold regression to the accepted countable-days requirement.

## Impact

Profile UI and tests; existing Firestore record format and transient day-count behavior are preserved.
