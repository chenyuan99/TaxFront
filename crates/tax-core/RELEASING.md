# Release TaxFront Core v0.3.0 via GitHub Actions

0.3.0 was published through GitHub Actions release runs #17 (crates.io) and
#19 (npm). Both registry versions are immutable; never change their package
sources or replace archives.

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
   both app manifests and locks to exact `@taxfront/core@0.3.0`. Migrate the worksheet to the
   new typed return API with native/WASM and browser/PDF parity tests.

Publication is manual and main-only. The candidate package is built from
the current JS source in CI and is smoke-tested as `0.3.1-dev.0`. Both consumers
still use the published `0.3.0` SDK. CI independently rebuilds that archive
from the [release run #19 source](https://github.com/chenyuan99/TaxFront/commit/9964159d164fa68dadd16d31119753cf2f3b086b)
and the verified v0.3.0 Rust build. Both consumer lockfiles must match its
integrity. Only the reproduced v0.3.0 archive is eligible for the existing
v0.3.0 publication workflow.
The old consumer tarballs are historical and are not release artifacts.
