## Why

The Review page currently exports a single fixed-layout PDF. Users need a way to verify the inputs behind an estimate and retain the report when PDF generation is unavailable.

## What Changes

- Offer a default-off checkbox for including reviewed inputs in local downloads (#130).
- Flow PDF sections over letter pages, preserving year, status, draft marking and page numbers on every page (#131).
- Offer a UTF-8 text download drawn from the same reviewed estimate (#132).

## Impact

The Review export component and frontend report services change. The existing JSON worksheet format remains the editable file format. Uses the existing PDF Oxide browser module.
