#!/bin/bash
# Install the local estimate server and TaxFront skill for this Codex user.
set -euo pipefail
cd "$(dirname "$0")"
home="${CODEX_HOME:-$HOME/.codex}"
target="$home/skills/taxfront"
if [[ -e "$target" || -L "$target" ]]; then
    echo "Existing TaxFront skill left untouched: $target" >&2
    exit 1
fi
node_path=$(command -v node)
if [[ -x /opt/homebrew/opt/node/bin/node ]]; then node_path=/opt/homebrew/opt/node/bin/node; fi
"$node_path" -e 'const [m,n] = process.versions.node.split(".").map(Number); if (m < 22 || (m === 22 && n < 12)) throw Error("Node 22.12+ required")'
command -v codex >/dev/null
codex mcp list --json | "$node_path" -e 'const rows=JSON.parse(require("node:fs").readFileSync(0,"utf8")); if(rows.some(x=>x.name==="taxfront")) throw Error("Existing taxfront MCP left untouched")'
[[ -f taxfront/scripts/stdio.mjs ]]
mkdir -p "$home/skills"
mkdir "$target"
cp -R taxfront/. "$target/"
codex mcp add taxfront -- "$node_path" "$target/scripts/stdio.mjs"
echo 'Open a fresh Codex session and ask $taxfront for an estimate.'
