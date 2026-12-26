#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
unzip -q dist/taxfront-skill.zip -d "$work"
tasks="$work/tasks"
jobs="$work/jobs"
node harness/harbor/build.mjs "$work/taxfront" "$tasks"
node harness/harbor/check.mjs "$tasks"

for agent in oracle nop; do
  harbor run -p "$tasks" -a "$agent" -e docker -n 2 -k 1 -r 0 -o "$jobs" --job-name "$agent"
done
node harness/harbor/check.mjs "$tasks" "$jobs"
