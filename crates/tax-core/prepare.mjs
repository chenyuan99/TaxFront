import { copyFileSync } from "node:fs";

const root = new URL("./", import.meta.url);
// Cargo is invoked explicitly by CI or the npm prepack script, not by Node.
copyFileSync(new URL("target/wasm32-unknown-unknown/release/tax_core.wasm", root), new URL("js/tax_core.wasm", root));
copyFileSync(new URL("LICENSE", root), new URL("js/LICENSE", root));
