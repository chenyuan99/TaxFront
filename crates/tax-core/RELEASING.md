# Release TaxFront Core v0.2.1 via GitHub Actions

The previous 0.2.0 registry version was published before the reviewed SDK integration; do not overwrite it. Use 0.2.1 for the reviewed source.

The release workflow is manual for publishing and validates pull requests without
credentials. The two registry jobs run independently after full consumer CI.

1. Merge the reviewed release PR. Run the workflow with both publishing inputs
   unchecked to verify the release.
2. In crates.io, open taxfront-core's trusted publishing settings. Add GitHub
   owner `chenyuan99`, repository `TaxFront`, workflow `tax-core-release.yml`,
   environment `crates-io`. Revoke any exposed or obsolete API tokens.
3. For the first `@taxfront/core` npm publication, confirm scope ownership and
   create a fresh least-privilege npm publishing token appropriate for CI.
   Set it privately as the `NPM_TOKEN` environment secret in the GitHub
   environment `npm`. Never put it in source or chat. After first publication,
   configure npm trusted publishing for the same repository, workflow and
   environment `npm`, and remove the bootstrap secret.
4. Open Actions → Release TaxFront Core → Run workflow on main. Select the
   registries still needing publication. An existing crates.io version is accepted only when its registry checksum,
   non-yanked status, and archived contents match the reviewed package. A
   mismatch stops publication; never republish an immutable version. Both jobs
   require the validated source and exact npm archive.
5. Verify registry versions and npm integrity, then switch both app manifests
   to exact `@taxfront/core@0.2.1` registry dependencies. Run CI/deploy. Only
   then start Form 1040 / UsTaxes filing work.

Current GitHub main retains the tax_core Rust import and all federal, New
Jersey, and self-employment APIs. The new npm package uses that same engine.
