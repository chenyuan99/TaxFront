## Tasks

- [x] Define v1 input-only format and privacy/compatibility constraints.
- [x] Implement strict encode/decode and local file controls.
- [x] Add synthetic schema, money, and route round-trip regression tests.
- [x] Update user documentation and validate OpenSpec, frontend lint, tests, and build.

Validation: strict OpenSpec, frontend lint, 54 tests with coverage (including the real SDK and PDF regressions), and production build passed locally. The optional full-app TypeScript check reports existing errors in untouched components and api.ts; no errors in changed files. Native and Functions code and published dependencies are unchanged.
