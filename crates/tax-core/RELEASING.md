# Release TaxFront Core v0.3.0 via GitHub Actions

0.2.1 remains the immutable published production dependency. 0.3.0 is a new
release candidate, never a replacement archive for an existing version.

1. Review and merge the candidate PR only after native, WASM, candidate npm
   package, and both pinned-consumer CI checks pass. Validate the manual
   workflow on main with publication inputs unchecked.
2. Keep crates.io trusted publishing configured for owner `chenyuan99`,
   repository `TaxFront`, workflow `tax-core-release.yml`, environment
   `crates-io`. Use the existing npm environment authentication; never
   expose credentials. Prefer configured trusted publishing.
3. Manually dispatch the workflow from main, selecting only desired registry
   jobs. Existing crates.io versions pass only if checksum, non-yanked
   status, and archived contents match. A mismatch stops publication.
   npm publication uses the archive produced and validated by the same run.
4. Verify both registry versions and npm integrity, then separately update
   both app manifests and locks to exact `@taxfront/core@0.3.0`. Retain current
   0.2.1 pins until that verification is complete. Migrate the worksheet to the
   new typed return API with native/WASM and browser/PDF parity tests.

Publication is manual and main-only. The candidate package is built from
source in CI; the old consumer tarball is used only to verify their existing
lockfile integrity, not as a new release artifact.
