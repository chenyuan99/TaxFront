#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
stage="${1:?Provide the staging directory}"
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT

# Install outside the checkout so missing dependencies cannot resolve from the build.
cp -R "$stage/taxfront" "$scratch/registry"
(cd "$scratch/registry/scripts" && npm ci --ignore-scripts --no-audit --no-fund)
unzip -q dist/taxfront-skill.zip -d "$scratch/skill"
unzip -q dist/TaxFront-MCP.zip -d "$scratch/codex"
bash -n "$scratch/codex/TaxFront-MCP/install.sh"
diff -qr "$scratch/skill/taxfront" "$scratch/codex/TaxFront-MCP/taxfront"
for kind in registry skill/taxfront; do
    TAXFRONT_RUNTIME_DIR="$scratch/$kind/scripts" node --test mcp/test/local.test.mjs
done
(cd dist && shasum -a 256 TaxFront-MCP.zip taxfront-skill.zip > SHA256SUMS)
