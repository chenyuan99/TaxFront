## Why

The existing engine benchmark does not check the packaged offline skill in isolated agent tasks. We need evidence that each task can be solved and that empty or incorrect submissions earn no credit before running model experiments.

## What Changes

- Generate ten Harbor tasks using only synthetic cases and the packaged skill.
- Exercise local MCP and CLI entry points with reference solutions.
- Gate the pilot on exact results for Oracle and Nop, with no model inference.

## Impact

Adds evaluation code and a read-only Actions workflow. No changes to tax rules, file formats, production agents, or the filing UI.
