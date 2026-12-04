import { spawnSync } from "node:child_process";
import { copyFileSync } from "node:fs";
const root = new URL("./", import.meta.url);
const result = spawnSync("cargo", ["build", "--locked", "--release", "--target", "wasm32-unknown-unknown"], { cwd: root, stdio: "inherit" });
if (result.status !== 0) throw new Error("Rust WASM build failed");
copyFileSync(new URL("target/wasm32-unknown-unknown/release/tax_core.wasm", root), new URL("js/tax_core.wasm", root));
copyFileSync(new URL("LICENSE", root), new URL("js/LICENSE", root));
