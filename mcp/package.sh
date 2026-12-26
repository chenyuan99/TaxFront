#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
npm --prefix mcp run build
mkdir -p dist
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
out="$stage/TaxFront-MCP"
mkdir -p "$out/taxfront/scripts"
cp -R .agents/skills/taxfront/. "$out/taxfront/"
cp LICENSE mcp/install.sh "$out/"
cp -R mcp/dist/*.mjs mcp/node_modules "$out/taxfront/scripts/"
cp LICENSE "$out/taxfront/"
(cd "$stage" && zip -qr TaxFront-MCP.zip TaxFront-MCP -x '*/.bin/*' '*/.package-lock.json')
(cd "$out" && zip -qr "$stage/taxfront-skill.zip" taxfront -x '*/.bin/*' '*/.package-lock.json')
mv "$stage/"*.zip dist/
