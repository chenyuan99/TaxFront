# Include prior-year federal overpayments applied to estimated tax

## Why

A filer who applied part of an overpayment to the next year currently sees too little paid. The existing comparison explicitly excludes this source.

## What Changes

- Extend the optional federal comparison with a separate user-entered amount applied from the preceding federal return. This supersedes the prior-year exclusion in the pending add-federal-payment-comparison change.
- Preserve the entry in a version 4 input draft and in the optional reviewed-input appendix. Keep older files readable and avoid changing their output format when the field is blank.
- Leave tax calculations, NJ payments, official form population, filing and SDK releases outside this change.

## Impact

The worksheet, shared file reader, authenticated draft validation, local tools and draft reports use one definition of payments. No new dependency or automatic data transfer.
