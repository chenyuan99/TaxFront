# Releasing taxfront-core

Review changes on main and wait for Rust tax core CI to pass. First confirm the
registry package name is available and the version is not already published.
Use an authenticated crates.io account and a scoped token; never commit or paste
the token into logs or chat.

From the repository root:

```sh
cd crates/tax-core
cargo test --locked
cargo package --locked --list
cargo package --locked
cargo publish --locked --dry-run
```

Review the extracted package and generated metadata. Ensure no credentials,
personal tax documents or application data are packaged. Check the full monorepo
WASM parity gate too. When the release has been approved and the registry account
is authenticated (use `cargo login` locally), run:

```sh
cargo publish --locked
```

Verify the registry listing and install the exact version in a clean Rust project.
Record a matching `taxfront-core-v0.1.0` Git tag after successful publication.
Alternatively, run the **TaxFront Core release** workflow on main with the
exact version and publish unchecked to validate. To publish using Actions,
first configure a protected GitHub environment named `crates-io` with required
reviewers and an environment secret named `CRATES_IO_TOKEN`. Use a scoped
crates.io token permitted to publish the new crate; use the publish option
only after reviewing the verified commit. Revoke the initial token after use
and configure crates.io Trusted Publishing for later versions if desired.
Published versions are immutable.
