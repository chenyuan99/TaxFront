## Why
A portal document currently requires a local download and a second upload to TaxFront. Processing can finish while the user is away from the app.

## What Changes
Add an opt-in Chrome companion, first-party connection page and authenticated Firebase token grant. Reuse document extraction and job outcomes. Do not add scraping, form filling, extension FCM registration or a signed-out queue.

## Impact
New chrome-companion capability. The existing tax-filing extraction contract and database indexes remain unchanged.
