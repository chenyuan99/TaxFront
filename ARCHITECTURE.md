# TaxFront — System Architecture

> This document covers system architecture. The visual design system (colors, type, spacing, components) lives in [`frontend/DESIGN_SYSTEM.md`](frontend/DESIGN_SYSTEM.md).

## Overview

TaxFront is a tax document management platform for individual filers and their accountants. Users upload tax documents, Gemini extracts structured fields, and AI agents summarize and audit them. Public tools at `/start` and `/calculator` give browser-local estimates without an account.

---

## Architecture

```
┌──────────────────────────────────────────────────────┐
│                    Client Browser                    │
│   React 18 + TypeScript + Vite 8.2 + TailwindCSS     │
│   Rust/WASM tax-core (estimates), PDF Oxide (drafts) │
└───────────────────┬──────────────────────────────────┘
                    │ Firebase SDK (auth, storage, Firestore listeners)
                    │ httpsCallable (agents, CRUD)
          ┌─────────▼───────────┐
          │  Firebase Platform  │
          │                     │
          │  Firebase Auth      │
          │  Firestore          │ ◄── documents, jobs, notifications
          │  Firebase Storage   │ ◄── raw document files (PDF, images)
          │  Cloud Functions    │ ◄── Genkit agents, triggers (Node 22)
          │  Cloud Messaging    │ ◄── data-only web push
          └─────────┬───────────┘
                    │ Genkit + @genkit-ai/google-genai
          ┌─────────▼───────────┐
          │   Google Gemini     │
          └─────────────────────┘
```

### Runtime environments

| Environment | Frontend | Backend |
|---|---|---|
| Development | `npm run dev` on :5173 | `cd functions && npm run serve` (Functions emulator) |
| Docker | Nginx on :80 (frontend only) | Deployed Cloud Functions |
| Production | Firebase Hosting (static) | Firebase Cloud Functions (Gen 2) |

There is no separate server. All server work runs in TypeScript Cloud Functions (`functions/src/`).

---

## Frontend

**Stack:** React 18, TypeScript 5.7, Vite 8.2, TailwindCSS 3.4, React Router 7, Firebase Auth via React context.

### Routing

`src/App.tsx` matches the public tools first, so they load without Firebase:

```
/calculator     → CalculatorPage   (public, browser-local WASM)
/start          → TaxWorksheetPage (public, guided worksheet)
everything else → FirebaseApp      (lazy-loaded)
```

A signed-in session renders the same tools inside the dashboard shell. `src/FirebaseApp.tsx` owns the remaining routes:

```
/login          → Auth
/register       → Register
/terms          → TermsOfService
/privacy        → Privacy
/contact        → Contact
/about          → About
/forms          → TaxForms
/storage-test   → StorageTest
/jobs           → Jobs            (auth-guarded)
/link-extension → LinkExtension   (auth-guarded)
/private        → PrivateReview   (auth-guarded, lazy-loaded)
/profile        → Profile         (auth-guarded)
/*              → Dashboard | AccountantDashboard | Auth
```

The catch-all renders `AccountantDashboard` when the signed-in user's email contains `"accountant"`; otherwise it renders `Dashboard`. Role detection is a client-side UI choice, not a permission.

### State management

`FirebaseApp` mounts one `AuthProvider` that subscribes to `auth.onAuthStateChanged` and waits for session restoration before rendering routes. Components call `useAuthUser()` to read the signed-in user or `null`. `jobService` and `notificationService` keep `onSnapshot` listeners on the user's `jobs` and `notifications` rows.

### Firebase integration (`src/firebase.ts`)

Initializes Firebase App, Auth, Storage, and Analytics. Credentials are injected at build time as `VITE_FIREBASE_*` environment variables.

### Local tax engines

- `services/taxCore.ts` loads the shared Rust `tax-core` WASM for deterministic estimates (integer cents, explicit tax years).
- `services/taxPdf.ts` lazily loads `pdf-oxide-wasm` to build a **DRAFT — NOT FOR FILING** report on explicit download. No upload or backend call is involved.

---

## Cloud Functions (`functions/`)

TypeScript Gen 2 functions on Node 22, built with Genkit 1.x and `@genkit-ai/google-genai`.

| Function | Trigger | Purpose |
|---|---|---|
| `runAccountant` | HTTPS callable | Accountant agent: income summary, estimate, deductions |
| `runAuditor` | HTTPS callable | Auditor agent: cross-references documents, flags audit triggers |
| `runFullAnalysis` | HTTPS callable | Runs both agents and returns separate reports |
| `runPrivateReview` | HTTPS callable | Private Mode: answers one structured question without document lookup |
| `worksheetDraft` | HTTPS callable | Saves, opens, or deletes a validated worksheet draft per year |
| `createExtensionToken` | HTTPS callable | Links the Chrome extension to the signed-in account |
| `createUserProfile` | HTTPS callable | Upserts the user profile |
| `getTaxDocuments` | HTTPS callable | Returns the user's document list |
| `getTaxSummary` | HTTPS callable | Counts documents by form type |
| `processNewTaxDocument` | Firestore create on `taxDocuments/{id}` | Gemini extraction plus job tracking (below) |
| `pushNewNotification` | Firestore create on `notifications/{id}` | Fans a notification out to the user's devices via FCM |

All callables require Firebase Auth (`worksheetDraft` also rejects anonymous sessions). Agent functions run with 1 GiB memory and a 300-second timeout.

### AI agents

- `src/ai.ts` builds one Genkit instance with the `googleAI()` plugin. `TAX_AGENT_MODEL` sets the Gemini model for the Accountant and Auditor; extraction and browser chat have separate settings.
- `src/flows/accountant.ts` and `src/flows/auditor.ts` define the agents. Their tools live in `src/tools/` and are pure functions, so they test offline.
- `src/semantic/taxFields.ts` is the single source for document classification, field aliases, and income totals. Both agents read from it so they agree on total income.

### `processNewTaxDocument`

1. Opens a job at `jobs/{jobId}`, keyed by document id so a retried trigger reuses it.
2. Fails the document and job if the record has no download URL.
3. Marks the job `processing` and calls `extractTaxDocument` (`src/flows/extractor.ts`). It downloads the file, sends it inline to Gemini with `EXTRACTION_PROMPT`, and writes the parsed `documentType`, `taxYear`, and `extractedData` back with `status: "processed"`. On error it writes `status: "error"` and `errorMessage`.
4. Closes the job as `completed` or `failed`. The job update and its `notifications/{id}` row are written in one transaction, and a terminal job is never notified twice.

---

## Data Model (Firestore)

### `users/{uid}`
```
name, taxId, businessType, updatedAt (ISO-8601), …profile fields
users/{uid}/fcmTokens/{token}       web push registration tokens
users/{uid}/worksheetDrafts/{year}  validated worksheet draft
```

### `taxDocuments/{documentId}`
```
userId:        string   (Firebase UID)
name:          string
type:          string   (MIME type)
size:          number
url:           string   (Storage download URL)
uploadDate:    ISO-8601 string
status:        "pending" | "processed" | "error"
documentType:  string   (W-2 | 1099-INT | …, set by extraction)
taxYear:       number | null
extractedData: map
processedAt:   ISO-8601 string
errorMessage:  string   (on error)
```

### `jobs/{jobId}` and `notifications/{id}`
Written only by the backend. The frontend reads them and may update only `read` on its own notifications. Both are queried by `userId` and ordered by `createdAt`, which needs the composite indexes in `firestore.indexes.json`.

---

## Document Upload Flow

```
1. User selects files in DashboardUpload.tsx; services/documentUpload.ts validates them
2. File uploaded to Firebase Storage from the browser
3. taxDocuments/{id} created with status="pending"
4. processNewTaxDocument opens a job and runs Gemini extraction
5. Document set to "processed" or "error"; job closed with a notification
6. pushNewNotification sends a data-only web push; the in-app bell updates via onSnapshot
7. Agents read extracted fields through src/tools/documentTools.ts
```

---

## Role-Based Access

| Role | Detection | Capabilities |
|---|---|---|
| User | `email` does not contain `"accountant"` | Upload docs, Dashboard, calculator, worksheet, Chat |
| Accountant | `email` contains `"accountant"` | AccountantDashboard, Auditor and Accountant agents |

The email check only chooses a dashboard. Callables authorize with the Firebase Auth token and scope data to `request.auth.uid`.

---

## Deployment

- **Frontend**: `npm run build`, deployed to Firebase Hosting via GitHub Actions.
- **Cloud Functions**: `firebase deploy --only functions`.
- **Firestore indexes**: `firebase deploy --only firestore:indexes`. Keep `firestore.indexes.json` a complete picture of live indexes.
- **Docker**: `docker-compose.yml` builds the frontend only and serves it with Nginx on :80.

### Environment Variables

| Variable | Used by | Purpose |
|---|---|---|
| `VITE_FIREBASE_*` | Frontend build | Firebase client config |
| `VITE_FIREBASE_VAPID_KEY` | Frontend build | Web push; when unset, push opt-in is hidden |
| `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY` | Frontend build | reCAPTCHA Enterprise |
| `GEMINI_API_KEY` / `GOOGLE_GENAI_API_KEY` | Cloud Functions | Gemini access for the Genkit `googleAI` plugin |

---

## Testing

| Layer | Framework | Location |
|---|---|---|
| Frontend | Vitest + jsdom | `frontend/src/**/*.test.*` |
| Cloud Functions | Vitest | `functions/test/` |
| Tax engine | Rust tests | `crates/tax-core/` |

Run frontend tests: `cd frontend && npm test`
Run function tests: `cd functions && npm test`

---

## Key Design Decisions

**Firebase as the primary data layer** — auth, storage, and database are all Firebase, so the frontend gets direct, rule-checked access to storage without a proxy.

**Cloud Functions only** — the earlier Flask backend was removed. All server logic is TypeScript in `functions/`, tested offline with Vitest and run locally with the Functions emulator.

**Job records as the channel back to the browser** — triggers have no HTTP response, so `jobs` and `notifications` carry progress and outcome. The frontend only reads them.

**One semantic layer for tax fields** — both agents take aliases and income totals from `src/semantic/taxFields.ts`, which keeps their totals in agreement.

**Local-first public tools** — `/start` and `/calculator` run the Rust/WASM engine in the browser without Firebase, accounts, or uploads.

**Email-based role routing** — a simple heuristic (`email.includes("accountant")`) picks the dashboard. A Firestore `roles` collection is the natural next step if real permissions are needed.
