import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve, join } from "node:path";
import { gunzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const version = "0.3.0";
const cargoManifest = readFileSync(resolve(root, "crates/tax-core/Cargo.toml"), "utf8");
const packageSection = cargoManifest.split("[package]")[1]?.split("\n[")[0] ?? "";
if (!/^name\s*=\s*"taxfront-core"\s*$/m.test(packageSection) ||
    !/^version\s*=\s*"0\.3\.0"\s*$/m.test(packageSection))
  throw new Error("Unexpected Rust release name or version");
const packages = resolve(root, "crates/tax-core/target/package");
const releaseBytes = readFileSync(join(packages, "taxfront-core-0.3.0.tgz"));
const releasedIntegrity = "sha512-" + createHash("sha512").update(releaseBytes).digest("base64");
const registryUrl = "https://registry.npmjs.org/@taxfront/core/-/core-0.3.0.tgz";
for (const app of ["frontend", "functions"]) {
  const pkg = JSON.parse(readFileSync(resolve(root, app, "package.json")));
  const lock = JSON.parse(readFileSync(resolve(root, app, "package-lock.json")));
  const dep = pkg.dependencies["@taxfront/core"];
  const entry = lock.packages["node_modules/@taxfront/core"];
  if (dep !== version || lock.packages[""].dependencies["@taxfront/core"] !== version ||
      entry?.version !== version || entry.resolved !== registryUrl || entry.integrity !== releasedIntegrity) {
    throw new Error(app + ": SDK version/integrity mismatch");
  }
}

function stringField(field) {
  const end = field.indexOf(0);
  return field.subarray(0, end === -1 ? field.length : end).toString("utf8").trim();
}

function expectedPackageFiles(sdk, expectedVersion) {
  const manifest = JSON.parse(readFileSync(join(sdk, "package.json")));
  if (manifest.name !== "@taxfront/core" || manifest.version !== expectedVersion)
    throw new Error("Unexpected npm release name or version");

  // Only the exact flat package manifest entries and regular files are permitted.
  const expected = new Map();
  for (const file of [...manifest.files, "package.json"]) {
    if (typeof file !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(file))
      throw new Error("Unexpected package manifest path");
    expected.set("package/" + file, readFileSync(join(sdk, file)));
  }
  return expected;
}

function verifyArchive(sdk, bytes, expectedVersion) {
  const expected = expectedPackageFiles(sdk, expectedVersion);
  // Inspect in memory without extracting archive paths to disk.
  const archive = gunzipSync(bytes, { maxOutputLength: 1024 * 1024 });
  let endOfArchive = false;
  for (let offset = 0; offset + 512 <= archive.length;) {
    const header = archive.subarray(offset, offset + 512);
    if (header.every(byte => byte === 0)) {
      endOfArchive = archive.subarray(offset).every(byte => byte === 0);
      break;
    }
    const name = stringField(header.subarray(0, 100));
    const prefix = stringField(header.subarray(345, 500));
    const sizeText = stringField(header.subarray(124, 136));
    if (prefix || (header[156] !== 0 && header[156] !== 48) || !expected.has(name) ||
        !/^[0-7]{1,12}$/.test(sizeText)) throw new Error("Unexpected npm archive entry");
    const size = Number.parseInt(sizeText, 8);
    const start = offset + 512;
    if (size !== expected.get(name).length || start + size > archive.length ||
        !archive.subarray(start, start + size).equals(expected.get(name)))
      throw new Error(name + " differs from validated source/build");
    expected.delete(name);
    offset = start + Math.ceil(size / 512) * 512;
  }
  if (!endOfArchive || expected.size !== 0) throw new Error("Incomplete npm archive");
}

verifyArchive(resolve(root, "released-sdk/crates/tax-core/js"), releaseBytes, version);
const candidate = readFileSync(join(packages, "taxfront-core-0.3.1-dev.0.tgz"));
verifyArchive(resolve(root, "crates/tax-core/js"), candidate, "0.3.1-dev.0");
console.log("Published v0.3.0 rebuild matches both consumer locks:", releasedIntegrity);
console.log("Verified development SDK archive against the current source and compiled WASM.");
