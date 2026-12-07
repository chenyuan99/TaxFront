# Adopt published TaxFront Core 0.3.0

## Why

The 0.3.0 native/WASM API centralizes scoped federal return estimates. The browser should consume the same published engine as Firebase, avoiding duplicate calculation rules.

## What changes

- Pin both npm consumers and lockfiles to the exact reviewed, published 0.3.0 SDK.
- Use its typed federal estimate for /start; keep validation, NJ calculation, presentation and draft export separate.
- Preserve browser-only processing and existing estimate limitations.
- Gate the upgrade on verified package integrity and native, WASM, browser, PDF and Functions CI.

No new tax rules, form population, deployment or filing capability.
