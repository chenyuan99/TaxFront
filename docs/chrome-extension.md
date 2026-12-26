# TaxFront Companion for Chrome

The MVP includes account linking, explicit document capture, a summary popup and polling for job outcomes. Chrome Web Store distribution and extension FCM registration are outside this release. The [original proposal](https://github.com/chenyuan99/TaxFront/blob/ded420263f91eaab587487c61e53f1eb5c918cfa/docs/chrome-extension.md) records the design alternatives.

## Try it

Use Chrome 120 or later. Download and unzip the **taxfront-companion** artifact from the Chrome companion workflow, or use Node 22 from the repository root.

```sh
cd extension
npm ci --ignore-scripts
npm test
npm run build
```

1. Open `chrome://extensions`, enable Developer mode, choose **Load unpacked** and select the folder containing the built manifest (`extension/dist` for a local build). Pin TaxFront Companion.
2. Open the popup and choose **Connect TaxFront**. Sign in on taxfront.io, verify the account and approve **Connect extension**. This requires the matching web and Functions deployment.
3. Open a synthetic HTTPS PDF, PNG or JPEG and choose **Send current file to TaxFront**. Alternatively, right-click a same-origin link, image or document page and choose **Send to TaxFront**.
4. A check mark means submitted. Open Jobs for the actual extraction outcome. The popup shows recent activity and lets you select a 1–15 minute interval, initially five minutes. Desktop notifications open Jobs.
5. Choose **Disconnect** to clear this Chrome profile. Signing out of the website alone leaves the companion connected. Disconnect before changing accounts or sharing the browser.

Chrome may suppress notifications at the OS level. Polling resumes when Chrome runs. The summary uses the existing getTaxSummary limit of 100, shown as 100+ at the limit. Active and unread counts use the latest 50 jobs and 50 notifications respectively.

## Deployment and verification

The existing Firebase workflow deploys the web page and callable together on main. The extension never needs service credentials or a build-time Firebase environment file. The manifest pins the unpacked ID to `cfhehfhemkbchgieikbkpggglhkipmbe`. Change the public key, web allowlist and tests together if switching to a store-assigned ID.

- Create the dedicated service account `taxfront-companion-signer@<project-id>.iam.gserviceaccount.com` without project roles or user-managed keys. On that account alone, grant the function runtime principal a custom role containing only `iam.serviceAccounts.signBlob`. In production the role is `projects/taxfront-1e142/roles/taxfrontCompanionBlobSigner`. Every workload sharing that principal can use the signer. Keep this binding off the project itself.
- The named Admin app uses the deployment project ID for signing. The default app continues to verify sessions and handle revocation. Verify the project is taxfront-1e142 and its Storage bucket uses the default appspot.com or firebasestorage.app name.
- Verify the deployed rules allow owner-only Storage writes and pending taxDocuments creation with the source field, and owner-only jobs and notifications reads. Reuse the checked-in indexes. Never relax rules, App Check or API key restrictions to make a test pass. Confirm the extension origin can use the project's Auth APIs before rollout.
- Run `npx --no-install playwright-core install chromium --no-shell` and `node smoke.mjs` in extension after building. The smoke test loads the packaged popup, verifies the link handshake and checks a synthetic grant, summary, capture and disconnect with simulated network responses. It never authenticates to production.
- With a designated test account and synthetic document, verify one Storage object, one pending record, one automatic processing job and one terminal notification. Close the web tab while waiting. Verify a second poll does not repeat the result, then disconnect and confirm capture stops. Repeat with a rejected input and verify no write.

## Access and privacy

The extension opens a ten-minute request bound to a random nonce and the originating tab. The first-party page checks the pinned ID and asks the worker to confirm readiness before requesting a custom token. The callable checks the caller and revocation status, ignores supplied owner IDs and rejects grants from custom-token sessions. The worker consumes a request once, exchanges the token and verifies the returned user ID. The grant signs the extension into the Firebase account with its normal user permissions.

The refresh token, public configuration, UID, polling interval and notification cursor are held in chrome.storage.local. Local Chrome profile access can expose these values. The short-lived ID token and pending request are session-only. Disconnect clears local state, alarms, notifications and the badge. For a lost device use [Revoke all TaxFront sessions](https://taxfront.io/link-extension) on the website after signing in. This affects every device. Existing ID tokens may remain valid until expiry.

Capture uses activeTab access and a credentialed, no-store HTTPS fetch limited to the active origin. No persistent content script, portal scraping, cookie API, analytics or signed-out queue is used. Cross-origin links must be opened in their own tab first. Redirects, local files, blob URLs, POST downloads and some embedded viewers or cookie policies can prevent capture. Use the regular dashboard upload if a direct URL is unavailable.

The worker validates MIME, signature and streamed size up to 10 MiB. It assigns a generic dated name to avoid copying signed URLs or account numbers from the path. A Firebase Storage multipart upload stores owner and source metadata. A create-only Firestore write uses the same random ID and a pending status. The existing trigger handles extraction. If the second write cannot be confirmed, check Jobs before retrying. A failed handoff can leave a Storage object without a document record.

Only generic outcomes appear on the desktop. The worker reads notification timestamps as ISO strings and tracks IDs at the cursor timestamp to handle ties. It never mutates jobs or marks messages read. The original website continues to handle web push.
