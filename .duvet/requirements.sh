#!/usr/bin/env bash
# Run from the project root. Review both pins together (see README.md).
set -euo pipefail
rev=8d91799584ea847c46107ff2f5a0abec659eb6f9
digest=0df3a468f1e075312808f7dbf1f6ad50b5b7b804e840f4d2abb216cd4fff3bcf
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
checker="$tmp/check_requirements.py"
curl -fsSL --retry 3 --proto '=https' \
  "https://raw.githubusercontent.com/chenyuan99/openspec-duvet-skill/$rev/skills/openspec-duvet/scripts/check_requirements.py" -o "$checker"
printf '%s  %s\n' "$digest" "$checker" | shasum -a 256 -c - >&2

case "$*" in
  --print-inventory) python3 -I "$checker" --print-inventory; exit ;;
  ''|--test) ;;
  *) echo 'Usage: bash .duvet/requirements.sh [--test|--print-inventory]' >&2; exit 2 ;;
esac

python3 -I "$checker" --advisory --baseline .duvet/requirements.jsonl 2>&1 | tee "$tmp/log"
if [[ -n ${GITHUB_STEP_SUMMARY:-} ]]; then
  {
    printf '### Filing requirement extraction (advisory)\n\n'
    sed 's/^/    /' "$tmp/log"
  } >> "$GITHUB_STEP_SUMMARY"
  if grep -Eq '^requirements: (finding|warning):' "$tmp/log"; then
    echo '::warning::Review filing obligation changes and wording in the job summary.'
  fi
fi
if [[ $* == --test ]]; then
  python3 -I .duvet/test_requirements.py "$checker"
fi
