# CourtVault MVP

Mobile-friendly React + Express application, with SQLite persistence and server-side authorization. Node 22+ required.

```sh
npm install
npm run dev
```

Open http://localhost:3000. Development opens the **clearly labeled local demo** as Alex (admin). Help & getting started provides customer account switching. Collection URLs open a sign-in screen; local demo identities are Miguel (intended customer) and Jamie (different account). The first collection contains a two-second, synthetic court animation. Other seeded collections are illustrative demo content. Video previews and collection covers are extracted from the actual recordings.

## First end-to-end flow

1. Payments → Record payment. Choose Miguel, Friday Night Hoops, PHP 350 and GCash or cash.
2. Verify payment → Confirm received. Choose Miguel's verified demo account, then create the link.
3. Copy/send the link with your normal messaging channel. CourtVault does not send messages or process payments.
4. Open it in a separate browser context. Sign in as Miguel and download the original.
5. Open the same link as Jamie: no titles, thumbnails or files are returned.
6. In Access & links, revoke Miguel's pass. A new download or range request is denied.

## Tests

```sh
npm test
npm run test:browser
npm run build
```

Server tests exercise payment verification, exact account binding, byte-identical and range downloads, forwarded links, signed-out requests, revocation, expiry, moving videos, unapproved videos, single-use/admin-approved invitations, CSRF and resumable upload offsets. Browser tests run in isolated data on port 3101, covering the actual payment/access/customer flow and mobile overflow. Install a Playwright Chromium browser with `npx playwright install chromium` if needed.

## Production configuration

Copy `.env.example` to `.env` and fill in actual credentials. Environment files load automatically. `DEMO_MODE=false` disables demo identities/endpoints and seed data. Production refuses to boot without a session secret. Never enable demo mode for private recordings.

- Configure Google and Facebook OAuth apps, with exact callback URLs `APP_URL/auth/google/callback` and `APP_URL/auth/facebook/callback`. Set HTTPS `APP_URL`, provider client IDs and secrets. Google uses code exchange and the authenticated UserInfo `sub`; Facebook uses code exchange and the authenticated Graph account ID. Neither uses a typed email to grant access.
- Set `ADMIN_ACCOUNT_IDS` to the verified provider-prefixed IDs for the seller (e.g. `google:123...`). Customer accounts are created only after successful provider sign-in.
- Configure a Google service account using `GOOGLE_APPLICATION_CREDENTIALS` and give it access to a **private Shared Drive folder**. Set `DRIVE_FOLDER_ID` to that folder. Shared Drive storage avoids personal service-account quota limits. This app never creates public permissions or changes sharing settings. Ensure the folder and its Shared Drive have no public/domain-wide/inherited reader access beyond the seller and service account before putting private recordings there.
- Deploy behind one trusted HTTPS reverse proxy on a persistent volume. Secure, HttpOnly, SameSite cookies and database sessions are enabled. Set proxy network restrictions so clients cannot bypass TLS termination. Mount `data/` (SQLite/WAL) durably and back it up. Single server process is the supported MVP deployment; do not run independent instances sharing upload sessions.

```sh
npm run build
npm start
```

Drive resumable sessions and provider credentials stay server-side. Uploads use sequential 4 MB chunks; interrupted sessions resume when the admin selects the same original file again. Session offsets survive restarts. Drive sessions can expire; expired sessions can be discarded in the upload center before starting a fresh upload. Uploaded bytes are never converted; recordings start unpublished. Logical collection membership is stored in SQLite; all Drive originals live in the private backing folder, without recursive folder access grants.

Downloads stream through the server, support a single byte range (including suffix/open ranges), and recheck identity, distribution approval, current membership, grant expiry and revocation on every request. No bearer download URLs or raw Drive URLs are delivered. Previously downloaded bytes or an already authorized active stream cannot be recalled. Video thumbnails are JPEG frames extracted from the actual original by FFmpeg on first request (about one second into the video, with a first-frame fallback for short clips). Collection covers use the first video visible to the current account. Empty collections and unsupported/corrupt recordings show a neutral preview-unavailable illustration. Originals are read without changing or converting them. Previews are cached privately in `data/.thumbnails/`; every request still checks current access and distribution approval, including cache hits. Deleting a recording removes its cached preview. The decoder uses a temporary loopback-only, separately authenticated source to seek through private storage; neither this worker source nor Drive credentials/URLs are sent to customers. Extraction is limited to two concurrent jobs, a 128 MB read budget, and bounded timeouts; files whose frame cannot be extracted within those limits use the neutral fallback. Failed extraction is retried on a later image request after a 30-second cooldown. The bundled `ffmpeg-static` binary is installed by npm; optionally set `FFMPEG_PATH` to an existing compatible FFmpeg executable. Deploy on a supported platform with permission to execute that binary. Keep the private thumbnail cache on the persistent data volume.

## Limits / integration verification

Production Google/Facebook and Drive credentials are not supplied. Their integration code is implemented but live provider calls have not been verified. Local tests use persistent local file storage and simulated provider identities; they do not prove the external services are configured. Copy-to-clipboard is the link handoff; sending through an email/SMS service is outside this MVP.

Design references: [Impeccable](https://github.com/pbakaus/impeccable), [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill), [Taste Skill](https://github.com/Leonxlnx/taste-skill). Figtree font license is in `public/assets/OFL.txt`. Legacy Unsplash demo images are retained in `server/covers/` with source credits in DESIGN.md; current collection covers use protected video frames instead.
