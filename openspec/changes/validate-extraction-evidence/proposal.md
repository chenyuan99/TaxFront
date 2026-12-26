# Validate document extraction evidence

## Why
The extraction prompt describes field types, but the write path accepts arbitrary shapes. Partial results can appear complete and document summaries may group forms by MIME type.

## What changes
- Canonicalize supported form labels and use extracted form types in summaries (#133).
- Validate new model responses against the per-form field catalog (#134).
- Persist review reasons on partial extractions (#135).
- Expose model and schema provenance to agent document tools (#136).

## Impact
Functions extractor, summary and document tools. Stored legacy records remain readable. No external dependencies or schema migration.
