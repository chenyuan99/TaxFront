import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
const version = "0.2.0";
const ref = "file:vendor/taxfront-core-0.2.0.tgz";
const metadata = JSON.parse(execFileSync("cargo", ["metadata", "--no-deps", "--format-version", "1", "--manifest-path", resolve(root, "crates/tax-core/Cargo.toml")]));
if (metadata.packages.length !== 1 || metadata.packages[0].name !== "taxfront-core" || metadata.packages[0].version !== version)
  throw Error("Unexpected Rust release name or version");
const archive = resolve(root, "frontend", ref.slice(5));
const bytes = readFileSync(archive);
const integrity = "sha512-" + createHash("sha512").update(bytes).digest("base64");
for (const app of ["frontend", "functions"]) {
  const pkg = JSON.parse(readFileSync(resolve(root, app, "package.json")));
  const lock = JSON.parse(readFileSync(resolve(root, app, "package-lock.json")));
  const dep = pkg.dependencies["@taxfront/core"];
  const entry = lock.packages["node_modules/@taxfront/core"];
  if (![ref, version].includes(dep) || lock.packages[""].dependencies["@taxfront/core"] !== dep ||
      entry.version !== version || entry.integrity !== integrity) throw Error(app + ": SDK version/integrity mismatch");
  if (dep === ref && (entry.resolved !== ref || !readFileSync(resolve(root, app, ref.slice(5))).equals(bytes)))
    throw Error(app + ": package differs from the release archive");
}
const temp = mkdtempSync(join(tmpdir(), "taxfront-release-"));
try {
  execFileSync("tar", ["-xzf", archive, "-C", temp]);
  const sdk = resolve(root, "crates/tax-core/js");
  const manifest = JSON.parse(readFileSync(join(temp, "package/package.json")));
  if (manifest.name !== "@taxfront/core" || manifest.version !== version)
    throw Error("unexpected release metadata");
  for (const file of [...manifest.files, "package.json"]) {
    if (!readFileSync(join(sdk, file)).equals(readFileSync(join(temp, "package", file))))
      throw Error(file + " is different from validated source/build");
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}
console.log("Both consumers and npm tarball match the validated v0.2.0 release:", integrity);
