# TaxFront documentation

This directory is the canonical source for TaxFront's Mintlify documentation. Maintain product guides, API reference, tax-form guides, navigation, and documentation assets here alongside the application code.

## Local preview

From the TaxFront repository root, using Node.js 22 or later:

```bash
cd docs
npm ci
npm run dev
```

The Mintlify CLI is pinned in `package.json` and `package-lock.json`. The repository's [documentation dependency workflow](../.github/workflows/upgrade-docs.yml) manages updates; do not commit `node_modules/`.

## Publishing

Connect the existing Mintlify project to the monorepo in its Git settings:

| Setting | Value |
| --- | --- |
| Git provider | GitHub |
| Repository | `chenyuan99/TaxFront` |
| Production branch | `main` |
| Documentation subdirectory | `/docs` |
| Site configuration | `docs/mint.json` |

Grant the Mintlify GitHub App access to TaxFront if necessary. Keep the existing custom domain and site settings. Preview and review changes in pull requests; once connected, Mintlify publishes changes from the configured production branch.

## Consolidation

The former standalone Mintlify repository's published content is already represented here. The Form 8843 guide is identical, while TaxFront's own introduction, API reference, navigation, branding, corrected links, and dependency workflow supersede the older starter-template versions.

The old repository's dependency-update branch includes generated dependencies and a separate package manifest. Use the monorepo's pinned, locked dependency workflow instead of importing those generated files.

Before retiring the standalone repository, verify the existing Mintlify project is connected to the settings above and has successfully published the introduction, API reference, and Form 8843 guide from TaxFront.
