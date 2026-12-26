# Extraction evidence design

Keep the form field catalog in the Functions semantic layer. Render field names into the model prompt and use that same catalog to select finite JSON numbers and nonblank strings before persisting. Select by complete normalized form labels, so 1040-NR cannot match 1040. Unknown forms retain the other classification and a review reason. Preserve an explicitly unknown year as null. Error on malformed envelopes.

Write provenance (model identifier and schema version), number of discarded keys and ordered review reasons alongside the accepted fields in a single document update. Reasons contain codes only. An empty reason list reports no detected parser issues; it conveys no assurance that the model read the source correctly. Identification-only forms need no monetary evidence. Historical records pass through without synthetic provenance.
