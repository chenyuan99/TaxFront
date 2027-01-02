

# TaxFront

[![GitHub Workflow Status](https://img.shields.io/github/actions/workflow/status/chenyuan99/TaxFront/frontend.yml)](https://github.com/chenyuan99/TaxFront/actions)
[![codecov](https://codecov.io/gh/chenyuan99/TaxFront/branch/main/graph/badge.svg)](https://codecov.io/gh/chenyuan99/TaxFront)

TaxFront is an AI-assisted tax document management platform for individual filers and accountants. Users upload tax documents, Firebase stores and tracks them, Cloud Functions extract structured tax data, and specialized AI agents produce preparation and compliance reports.

## Private Mode

Sign in and choose **Private Mode** on the dashboard. In supported desktop Chrome on HTTPS or localhost, Gemini Nano prepares an English question and optional local PNG, JPEG or PDF (up to three pages and 10 MB). The first use may require a model download. If Chrome cannot prepare the preview, no cloud review starts.

Check the read-only preview for mistakes, names and context that could identify you. **Back to question** keeps the original input. **Answer on device** uses the local model. **Send to cloud Gemini** shares the displayed question, role, topic, form and year through the authenticated `runPrivateReview` callable. Firebase also receives normal authentication and connection metadata. The review does not access saved documents or automatically retry a failed cloud request.

**Show original names** substitutes recognized aliases in the answer and checks in browser memory. Clearing or leaving discards the review. A sent question cannot be recalled. Pseudonymization can miss details, and AI can mix up parties or misread amounts. Check the original records.

Run `npm --prefix frontend test -- src/privacy` and `npm --prefix functions test -- test/privateReview.test.ts` from the repository root. The functions test and build scripts copy the shared question policy from the frontend before compiling or running. For end-to-end checks use synthetic cases only. Compare the approved preview with both the callable data and the provider request.

## Current Architecture

TaxFront has two runtime paths: a **browser-first tax worksheet and calculator** and the
Firebase-backed document management and AI workflow. Both use the same
deterministic Rust tax engine where tax computation is needed. The public worksheet
also uses a separate Rust/WASM PDF engine for optional, browser-local draft exports.

```mermaid
flowchart TD
    subgraph Browser["Browser — React 18 / TypeScript / Vite / TailwindCSS"]
        Calculator["Public /calculator"] --> BrowserWasm["tax-core WASM instance"]
        Worksheet["Public /start worksheet"] --> BrowserWasm
        Worksheet -->|Review and explicit download| PdfWasm["PDF Oxide WASM — lazy-loaded"]
        PdfWasm --> DraftPdf["Local draft PDF download"]
        App["Document and AI application"]
    end
    subgraph Cloud["Firebase / Google Cloud"]
        Auth["Firebase Auth"]
        Data["Storage + Firestore"]
        Functions["Cloud Functions — Node 22"]
        Agents["Genkit + Gemini"]
        NodeWasm["Accountant WASM instance"]
    end
    App --> Auth
    App --> Data
    App --> Functions
    Data -->|New document| Functions
    Functions --> Agents
    Functions --> NodeWasm
    Core["Rust tax-core — crates/tax-core"] --> Artifact["Shared WASM + JS adapter"]
    Artifact -.-> BrowserWasm
    Artifact -.-> NodeWasm
```

| Layer | Responsibility |
| --- | --- |
| Browser worksheet and calculator | Public, guided worksheet and local federal ordinary and limited qualified-dividend/net-capital-gain estimates, New Jersey ordinary income tax estimates, and ordinary Schedule SE estimates for tax years 2024–2027. No calculator input is submitted to a calculation server; the route does not initialize Firebase. |
| Browser PDF export | PDF Oxide (`pdf-oxide-wasm`) generates a draft worksheet PDF from the reviewed estimates. Loaded only on download; no account, upload, or backend request for generation. |
| Shared calculation engine | Dependency-free Rust, integer-cent inputs and outputs, tax-year rules and explicit unsupported-year errors. Compiled WASM and one JS/TypeScript adapter are shared across React and Node. |
| Firebase application | Authentication, uploads, document status, profiles, jobs, and authenticated callable Functions. |
| Cloud Functions | Document extraction, accountant/auditor orchestration and semantic field aggregation. Accountant calculation tools call the same WASM engine. |
| Deployment | Firebase Hosting serves static frontend assets, including WASM. Firebase Cloud Functions remains the production backend. Docker/Nginx is a separate self-hosting configuration. |

The browser route is loaded independently from the Firebase application.
The installed, version-pinned SDK supplies `tax_core.wasm` for the frontend;
the calculation engine does not require a separate HTTP service. Spin or
other standalone WASM runtimes are not part of the current deployment.

### Frontend caching

Firebase Hosting and both Nginx containers serve Vite's hashed JS, CSS and WASM
files with `Cache-Control: public, max-age=31536000, immutable`. Reserve
`/assets/` for versioned build output. Keep HTML, service workers and other
stable URLs outside this rule.

After each `npm run build --prefix frontend`, run `node scripts/prepare-hosting.mjs`
before a manual Firebase deployment. Use `--config firebase.deploy.json` for
Hosting, as the deployment workflow does. The generated config limits the
header to existing files in that build, preventing long-lived 404 responses
for retired bundles. To check it locally, run

```sh
firebase emulators:exec --only hosting --project demo-taxfront --config firebase.deploy.json "node scripts/check-hosting.mjs"
```

## Main Capabilities

- Guided [browser tax worksheet](https://taxfront.io/start) with tax basics, ordinary income, confirmed qualified dividends and limited eligible net capital gain, deductions, optional NJ estimate and review. Download a draft worksheet PDF locally using the open-source PDF Oxide Rust/WASM engine; it is not an official tax form. No account or document upload is required. Save an optional unencrypted JSON input draft to your device and reopen it from /start; keep the file private and reconfirm eligibility before recalculating. Editing either preferential amount also clears its confirmation, even when the combined amount stays the same.
- **UsTaxes compatibility** — In [the worksheet](https://taxfront.io/start), choose **Open worksheet file** to review a UsTaxes JSON save (up to 1 MiB) locally. Select a year and download the original unchanged, including unrecognized data. Both repository samples open in review mode because their years predate the tax engine. For a supported year with a recognized filing status, explicitly transfer W-2 wages and federal withholding, 1099-INT income, ordinary and qualified 1099-DIV amounts and estimated payments. Check skipped forms, capital gains, deductions, state amounts and other missing inputs manually. Worksheet edits export as a separate TaxFront draft (16 KiB limit). Both files are unencrypted.
- Browser-local Rust/WASM tax calculators for 2024–2027: federal ordinary income, New Jersey ordinary income, and separate self-employment estimates.
- Firebase Authentication with separate user and accountant experiences.
- Direct document upload from the browser to Firebase Storage.
- Firestore-backed document status, summaries, profile data, and extracted fields.
- Gemini-powered document extraction for W-2, 1099-NEC, 1099-INT, 1099-DIV, 1098, 1040, Schedule C, and fallback `other` documents.
- AI Accountant agent for 2024 federal tax preparation estimates, deductions, credits, AGI flow, withholding, and action items.
- AI Auditor agent for data quality checks, cross-form consistency, IRS audit triggers, and risk scoring.
- Docker setup for serving the frontend behind Nginx.

## Runtime Components

### Frontend (`frontend/`)

The frontend is a React 18, TypeScript, Vite, TailwindCSS application.
`frontend/src/App.tsx` routes to either the public worksheet/calculator or
`frontend/src/FirebaseApp.tsx`. The latter initializes Firebase through
`frontend/src/firebase.ts`, uploads documents from dashboard components,
and calls Cloud Functions through `frontend/src/services/api.ts`.
The calculator loads its JS and WASM assets independently and keeps entered
tax amounts in browser memory.

Key routes and views include login, registration, dashboard, accountant dashboard, tax calculator, tax forms, jobs, profile, storage test, and static legal/info pages.

### Estimating New Jersey resident income

In [Calculator](https://taxfront.io/calculator) or the [guided worksheet](https://taxfront.io/start),
choose 2024 or 2025 and New Jersey. In the worksheet, select the state under
Tax basics and enter the state amounts under Payments & New Jersey.
For a full year of NJ residency, choose your NJ filing status and enter NJ-1040
line 29 gross income. Use 0 if none. Single and separate filers use a $10,000
threshold. Joint filers, heads of household and qualifying surviving spouses
use $20,000. At or below the threshold, ordinary NJ tax is zero. You may still
need to file to recover withholding, estimated payments or credits.

For NJ income, use a period for cents and optional thousands separators, as
in `10000.01` or `10,000.01`. If you paste `10,000,00`, both screens keep
the entry visible for correction and block the calculation. Plain numbers
display with grouping when you leave the field. Focusing a valid grouped
amount hides the commas and preserves the selected digits. You can tab
back to replace the value, including one loaded from a worksheet file.

Above the threshold, enter line 42 directly or select **Estimate line 42 from deductions**.
Use the exemption amount from line 13 on line 30, the total of eligible lines
31–37c and the elected property tax deduction from line 41. Enter 0 for any
unused amount. If you chose the property tax credit, enter 0 on line 41.
Use Worksheet H or Schedule NJ-COJ to determine your election. The helper
checks the $15,000 ceiling ($7,500 for separate filers who maintained the
same main home). You determine eligibility.

For example, $60,000 gross less $1,000 in exemptions and $2,000 of other
deductions leaves $57,000 on line 39. A $7,000 property deduction leaves
$50,000 on line 42. The preview floors the final estimate at zero.
**Apply to line 42** copies only the editable result. Closing clears the
breakdown. Worksheet files omit the breakdown and same-home answer.
The NJ result shows the line 42 amount used when you calculated. For example,
if you entered $40,000 and preview $50,000, the result still uses $40,000
until you apply the preview and recalculate.

The rate schedule gives an estimate. For line 42 below $100,000 the NJ-1040
instructions use a tax table, so the amount on line 43 can differ. A
single filer with $10,000.01 on line 29 and $5,000 on line 42 gets a $70
ordinary NJ estimate before credits. Re-enter line 42 after editing line 29.
Changing the tax year, federal filing status or state clears the NJ status
and amounts. Changing only the NJ status keeps the federal inputs.
See the [2024 instructions](https://www.nj.gov/treasury/taxation/pdf/other_forms/tgi-ee/2024/1040i.pdf#page=22)
and [2025 instructions](https://www.nj.gov/treasury/taxation/pdf/other_forms/tgi-ee/2025/1040i.pdf#page=22).

To check keyboard editing, the narrow-screen summary and v3 file round trips,
run `npm run build` in `frontend`, then start
`npm exec -- vite preview --host 127.0.0.1 --port 4173 --strictPort`.
In another terminal in `frontend`, with Python Playwright and its Chromium
browser installed, run `python3 tests/nj_income_browser.py -v`. The tests
use synthetic amounts and block requests outside the local preview.

Rate-only estimates use the federal filing status and skip the threshold.
This is the only option for 2026 and 2027. NJ tax contributes to the combined
estimate. The payment comparison covers federal tax alone. The worksheet
does not determine filing obligations, residency, credits or refunds.

With no applied overpayment entered, choosing an NJ resident status saves
that status and line 29 in a version 3 input draft. Other drafts without an
applied amount save as version 2. Versions 1 and 2 reopen in rate-only mode for NJ. Review the
state status and amounts after reopening. Draft PDF and text reports describe
the calculation method and include entered state amounts only on request.

### Entering federal worksheet amounts

In the [guided worksheet](https://taxfront.io/start), use a period for cents.
Both `1234.56` and `1,234.56` work. The worksheet flags entries such as
`5,00` for correction and groups valid amounts when you leave the field.
Enter `5.00` for five dollars or `500` for five hundred. Correct malformed
entries before saving a draft. Only net self-employment profit can be negative.

For the optional federal comparison, enter withholding, direct estimated
payments and your share of any federal overpayment credited from the previous
return to this year's estimated tax. Leave refunds and state payments out.
For example, $1,234.56 withheld, $0.01 paid directly and $10.02 applied
give $1,244.59 in payments. A Form 1040 line 26 total already includes
the applied amount. Split that total before entering the two amounts.
Only the federal taxes included in the estimate enter the comparison.

Blank payments count as zero. Entering an applied amount, even zero,
creates a version 4 draft. Use an updated reader to reopen it. Versions
1–3 open with the applied amount blank. Turning off comparison leaves
entries in the input draft but omits them from review and reports.
Changing tax years clears all three payments. The worksheet never infers
an applied payment from a UsTaxes import.

### Shared Rust/WASM Tax Core (`crates/tax-core/`)

The native Rust library implements federal ordinary income rate schedules,
New Jersey Table A/B rate schedules, and ordinary Schedule SE estimates.
All calculations are estimates, not full tax-return preparation. The frontend
loads the versioned WASM asset through `frontend/src/services/taxCore.ts`;
Functions load the same version of the WASM SDK from the locked npm dependency
using `functions/src/taxCore.ts`. The legacy checked-in binary is not used by
those consumers; native/WASM CI validates the new candidate independently. The Rust crate, WASM ABI, and test fixtures are maintained together.

See [tax-core documentation](crates/tax-core/README.md) for supported rules,
official sources, exclusions, and the reproducible WASM build commands.

### Browser PDF engine (PDF Oxide)

[PDF Oxide](https://github.com/yfedoseev/pdf_oxide) is an independent Rust/WASM
PDF library, integrated through the pinned `pdf-oxide-wasm@0.3.77` npm package
(MIT OR Apache-2.0; [license notices](frontend/public/licenses/pdf-oxide/)).
It is separate from `tax-core`: the calculation engine produces integer-cent
estimates, and the PDF engine renders the same worksheet review summary without
recalculating taxes. `frontend/src/components/WorksheetPdfDownload.tsx` imports
`frontend/src/services/taxPdf.ts` on demand, initializes the browser WASM binding,
and downloads the PDF through a local Blob URL. The separate WASM asset is not
loaded during normal calculator or worksheet navigation.

The PDF is labeled **DRAFT — NOT FOR FILING** and is not a populated IRS or NJ
return. `frontend/src/services/taxPdf.test.ts` exercises the actual browser WASM
binary, verifies report content, and tests synthetic text-field round-trips on
both pages of a blank 2025 Form 1040. Official form mappings, checkbox/radio
behavior, visual appearances, and filing-specific calculation rules require
further validation before exposing populated official forms. See the [browser
PDF OpenSpec change](openspec/changes/add-browser-tax-pdf/) and the separate
[filing PDF proposal](openspec/changes/add-filing-pdf-output/).

### Production Cloud Functions (`functions/`)

The root `functions/` package is the backend. It uses Node 22, Firebase Functions v2, Firebase Admin, Genkit, and `@genkit-ai/google-genai`.

Callable functions:

| Function | Purpose |
| --- | --- |
| `runAccountant` | Runs the Accountant agent for the authenticated user. |
| `runAuditor` | Runs the Auditor agent for the authenticated user. |
| `createUserProfile` | Upserts the current user's profile in Firestore. |
| `getTaxDocuments` | Returns the current user's latest tax documents. |
| `getTaxSummary` | Aggregates document counts and last update metadata. |

Firestore trigger:

| Trigger | Purpose |
| --- | --- |
| `processNewTaxDocument` on `taxDocuments/{documentId}` | Downloads the uploaded file URL, calls Gemini extraction, writes `documentType`, `taxYear`, `extractedData`, `status`, and `processedAt`. |

The Accountant and Auditor request `googleai/gemini-4-carbon` through Genkit. Document extraction still requests `googleai/gemini-2.5-flash`. Dashboard agent prompts live in `functions/prompts/` and are copied into `functions/lib/prompts/` during build.

The [evaluation harness](harness/README.md) runs the engine, Accountant, review strategies and practice exams. Existing commands under `tests/taxcalcbench/` remain supported.

The [Accountant evaluation baseline](tests/taxcalcbench/prompts/README.md) uses TaxCalcBench’s TY2025 federal prompt and synthetic PDFs. It runs separately from authenticated preparation.

The [paired review experiment](tests/taxcalcbench/EXPERIMENT.md#paired-review-experiment) compares a shared draft, self-review, independent verification and verification with TY25 Rust tools. Its offline demo requires no API key.

The [Enrolled Agent practice benchmark](tests/taxcalcbench/SEE.md) tests Accountant knowledge on 60 public IRS questions across all three SEE parts.

### Semantic Layer (`functions/src/semantic/`)

`taxFields.ts` is the single source of truth for document classification, extracted-field aliases, and income aggregation. Both the accountant and auditor tool sets read from it so their figures cannot drift apart. Add field lookups and income totals there rather than in individual tools.

### Docs And Design Assets

Use [OpenSpec](openspec/config.yaml) for behavior changes. Check the [accepted requirements](openspec/specs/) and [change proposals](openspec/changes/) before starting. [AGENTS.md](AGENTS.md) covers development commands, validation and test conventions.

The [Mintlify documentation workspace](docs/README.md) contains published TaxFront guides and API documentation. The design-system docs in `frontend/` define the UI palette, component patterns and implementation conventions.

## Data Model

### `users/{uid}`

```text
name: string
taxId: string
businessType: string
updatedAt: ISO-8601 string
```

### `taxDocuments/{documentId}`

```text
userId: string
name: string
originalName: string
type: string
size: number
url: string
uploadDate: ISO-8601 string
status: "pending" | "processed" | "error"
documentType: string
taxYear: number | null
extractedData: object
processedAt: ISO-8601 string
errorMessage: string
```

## Document Flow

1. A signed-in user selects a PDF or image in the React dashboard.
2. The browser uploads the file directly to Firebase Storage.
3. The browser creates a `taxDocuments` Firestore record with `status: "pending"` and the download URL.
4. `processNewTaxDocument` runs on Firestore creation.
5. The function downloads the file and sends inline PDF/image content to Gemini.
6. Extracted fields are written back to Firestore as `extractedData`; status becomes `processed` or `error`.
7. `runAccountant` and `runAuditor` fetch the user's documents, invoke tools, and return structured reports.

## Getting Started

### Prerequisites

- Node.js 22+ for frontend and root Cloud Functions.
- npm.
- Firebase CLI.
- Google Cloud / Firebase project access.
- Docker and Docker Compose for self-hosted local deployment.

### Frontend

```bash
cd frontend
npm install
npm run dev
```

The Vite dev server runs on `http://localhost:5173` by default.

Build and test:

```bash
cd frontend
npm run build
npm test
npm run lint
```

To test federal input editing and draft downloads in Chromium, run
`npm exec -- vite preview --host 127.0.0.1 --port 4173 --strictPort` after the
build. From another terminal in `frontend`, run
`python3 tests/worksheet_amounts_browser.py -v` with Python Playwright and
Chromium installed. The test uses synthetic amounts and a local preview.

Frontend environment variables use the `VITE_FIREBASE_*` prefix. See `frontend/.env.example`.

Browser notifications for finished processing jobs need `VITE_FIREBASE_VAPID_KEY` — the Web Push certificate key pair from Firebase Console → Project Settings → Cloud Messaging. Leave it unset and the app builds and runs normally; the in-app notification bell still works, only the browser-level push opt-in is hidden.

### Cloud Functions

```bash
cd functions
npm install
npm run build
npm run serve
```

`npm run serve` runs the build and starts the Firebase Functions emulator.

Deploy:

```bash
cd functions
npm run deploy
```

Required runtime configuration includes Firebase project credentials and Google AI/Genkit access for Gemini.

## Docker

> The browser WASM build uses the version-pinned SDK installed by npm.

```bash
docker compose up --build
```

Default services:

| Service | Port | Description |
| --- | --- | --- |
| Frontend | `80` | Built React app served by Nginx. |

Cloud Functions are deployed with the Firebase CLI rather than containerized.

See [docker/README.md](docker/README.md) for environment variables, health checks, and maintenance notes.

## Testing

```bash
cd frontend
npm test
```

```bash
cd functions
npm test
```

Cloud Function tests live in `functions/test/` and run offline under Vitest: `taxFields.test.ts` covers the semantic layer, and `tools.test.ts` invokes the Genkit tools directly. Frontend tests also use Vitest.

## API Notes

The current frontend uses Firebase callable functions for the active AI agent APIs. Some older REST-style documentation remains in root and `docs/` Markdown files for historical context and API planning, but root `functions/src/index.ts` is the source of truth for production callable functions.

The frontend can regenerate OpenAPI types when `api-docs/openapi.yml` changes:

```bash
cd frontend
npm run generate:api
```

## Security

TaxFront handles sensitive tax documents and personally identifiable information. Keep service account JSON files, API keys, and `.env` files out of commits. Firebase Auth is required for callable production functions, and Firestore queries scope user document reads to the authenticated UID.

See [SECURITY.md](SECURITY.md) for vulnerability reporting and security policy details.

## Known Gaps

- Accountant filing status is still hardcoded to `single` in the dashboard call path.
- The older REST helper methods in `frontend/src/services/api.ts` may not match the callable-only production function names.
- Root and `docs/` API Markdown includes historical `taxRAG` and REST endpoint content that should be treated as legacy unless reconciled with `functions/src/index.ts`.

See [TASKS.md](TASKS.md) for the active backlog.

## License

[![FOSSA Status](https://app.fossa.com/api/projects/git%2Bgithub.com%2Fchenyuan99%2FTaxFront.svg?type=large)](https://app.fossa.com/projects/git%2Bgithub.com%2Fchenyuan99%2FTaxFront?ref=badge_large)

## Contact

Yuan Chen - [@chenyuan99](https://github.com/chenyuan99)

Project Link: [https://github.com/chenyuan99/TaxFront](https://github.com/chenyuan99/TaxFront)
