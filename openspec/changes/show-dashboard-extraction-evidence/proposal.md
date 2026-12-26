## Why

Signed-in filers need to identify incomplete document extractions and compare them with their originals. The stored records already include retained fields and extraction evidence. The dashboard shows processing status alone and uses legacy endpoint names.

## What Changes

- Read documents and their summary through the deployed authenticated callables.
- Explain extraction review reasons and provide a filtered view of flagged uploads.
- Show individual retained fields and available provenance under a disclosure.

## Impact

Affects the signed-in dashboard and filing guide. Uses the existing extraction contract and Firebase SDK.
