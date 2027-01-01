## Why

On /start the formatter strips commas before validation. Pasting `10,000,00` becomes a million dollars of wages. Withholding of `5,00` and estimated payments of `1,00.01` produce a saved and reviewed $600.01. The draft reader already rejects those original strings.

## What Changes

- Validate federal worksheet entries against the existing draft amount grammar before grouping or calculation. Keep invalid text visible with field guidance.
- Allow natural editing of plain, restored and applied amounts, including permitted signed losses. Preserve the selection when removing display commas.
- Exercise the guided worksheet, dependent deduction helper, payment comparison, local JSON and review with synthetic data.

## Impact

The change covers federal entries on /start and the matching dashboard worksheet. The existing file versions, published SDK, independent calculators, NJ inputs and PDF mapping gate (#102) retain their contracts.
