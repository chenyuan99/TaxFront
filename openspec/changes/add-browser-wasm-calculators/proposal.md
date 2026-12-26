# Browser-first WASM calculators

## Why

The existing browser calculator exposes federal and New Jersey estimates, but
ordinary Schedule SE is only available through the accountant tool. Moreover,
the public calculator currently initializes the Firebase application and
waits for auth before rendering.

## What changes

- Route /calculator to a public, independently loaded React page.
- Expose the existing Schedule SE WASM API with year, signed net profit,
  covered wages, tax components and deductible-half output.
- Keep income-tax and Schedule SE estimates separate; retain exact cent
  amounts through display, and share one local WASM instance.
- Disable calculation when WASM cannot load and support retry.
- Document the browser and Firebase runtime paths.

No new runtime dependencies, Spin service, cloud deployment or additional state
tax schedules are introduced.
