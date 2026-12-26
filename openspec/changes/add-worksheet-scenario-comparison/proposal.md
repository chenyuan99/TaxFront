# Change: Compare two worksheet scenarios locally

## Why

Users editing an estimate currently have to copy the original figures elsewhere to see which inputs and outcomes changed.

## What Changes

- Pin, replace and remove a baseline from a successful review (#127).
- Show exact signed differences alongside the original and recalculated values (#128).
- List changed active worksheet inputs, including year and filing status (#129).

## Impact

- Affected spec: tax-filing
- Affected code: browser worksheet review and its React state
