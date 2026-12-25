# Support UsTaxes saves in the local worksheet

## Why

Both repository samples predate the native TaxFront worksheet. They contain
multiple years and fields that do not fit a single-year estimate. The old Flask
development viewer is gone.

## What changes

- Recognize the sample format locally, review one year at a time and allow a lossless download.
- Offer a separate, explicitly confirmed transfer of supported amounts to a new worksheet.
- Protect both original samples and the native v1/v2 contract in frontend CI.

No new tax rules, live agent calls, server storage or changes to the native file format.
