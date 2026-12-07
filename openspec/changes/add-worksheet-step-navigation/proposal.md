# Navigate completed worksheet steps

## Why

Reviewing or editing an earlier section requires sequential Back actions. A direct backward edit should be accessible without allowing users to bypass validation.

## What changes

Make earlier steps native keyboard-operable buttons, focus the new step heading, and invalidate results on backward navigation. Future steps remain noninteractive and normal validation is still required before review.

## Impact

- Affected spec: tax-filing
- Affected code: frontend local worksheet workflow and regression tests.
- Tracking: #115
