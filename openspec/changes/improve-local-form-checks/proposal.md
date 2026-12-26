# Improve offline form checks

## Why

The local skill exposes rate-schedule estimates even when a form needs a whole-dollar table lookup. A prior-year checkbox, a conflict between transaction dates and term labels, or an omitted spouse in a credit calculation can change downstream lines.

## What Changes

- Add limited 2024 and 2025 Form 1040 line 16 and 2025 New York IT-201 state table and household credit tools to the offline skill.
- Pass confirmed business losses through the existing signed engine interface. Covered wages remain nonnegative.
- Route exact form questions separately from estimates. Check evidence before selecting a worksheet and reconcile affected lines again.
- Use synthetic tests derived from published instructions. Keep evaluation material outside the skill and tests.

## Impact

Only the local MCP surface, skill and guidance change. The ordinary rate schedule, browser workflows, hosted tools and filing scope remain unchanged.
