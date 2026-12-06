# Add federal payment comparison to the local worksheet

## Why

The worksheet computes included taxes but cannot compare them against federal payments. This is the first vertical slice toward a structured federal return engine.

## What changes

- Add opt-in same-year federal income withholding and estimated payments to /start.
- Compare exact cents against ordinary federal income tax plus ordinary SE tax; never mix NJ tax into the federal comparison.
- Share the same comparison with the draft PDF; no official return or refund guarantee.
- Keep published taxfront-core 0.2.1 unchanged; move composition to Rust in a separately versioned follow-up.

## Non-goals

Credit eligibility, special rates, penalties, prior-year applied overpayment, official forms, e-filing and state payment calculations.
