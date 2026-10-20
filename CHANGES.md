# CoEdit final fixes and local-testing handoff

Continued from the user-supplied latest archive. No new project, deployment, real SMTP provider integration, CRDT redesign or wire-protocol change.

- Landing Log in/Start writing now route to login; authenticated users see their workspace instead of login/signup. Existing registration links remain direct. Original landing markup/styles and Brand are preserved.
- Login has no minimum/helper and uses a separate backend request model. Short wrong passwords receive “Invalid email or password.”; signup/reset retain 11 characters and BCrypt's 72-byte safety boundary. Valid unverified accounts retain verification feedback.
- Workspace creation starts empty, uses an independent keyed form and disables autocomplete where browsers honor it.
- Turn Into closes on outside pointer, Escape, same trigger, selection and hash navigation; listener cleanup and pointer selection preservation added. Existing formatting operations unchanged.
- Lazy client-side PDF export added alongside TXT/Markdown: A4, pagination, title, existing block kinds, selectable text, bundled Unicode fonts, safe filenames and fresh account-document authorization. Unsupported glyphs fail clearly rather than silently disappear.
- Existing ACK/offline save status behavior audited and regression-tested; no false-save or manual offline control introduced. Invitation, share creation and removal feedback improved.
- Backend demo seeder and credential environment variables removed. Browser demo stays isolated and unchanged. Explicit legacy-account cleanup helper requires authenticated exact identity and operator confirmation.
- Session/logout appears before a separately styled Danger Zone. Account deletion requires live password/DELETE validity, has Cancel, and does not dismiss through Escape/backdrop.
- Account deletion now locks and transactionally deletes owned documents (including Trash) and workspaces, then anonymizes/revokes the account. Mixed-ownership workspaces block all mutation. Post-commit permission events invalidate document access; original per-message/idle session checks remain.
- Production signup defaults disabled through SIGNUP_ENABLED until SMTP is configured/tested later. Mailpit local URLs and mandatory verification/reset remain. No real email provider was configured.
- Updated unit, PDF, SSR, database and browser/full-stack regression coverage. Verification scripts retain full gates and preserve volumes. Load tests now require a deliberately registered verified test account and create their own workspace.

## Dependencies, migrations and configuration

Added pdf-lib 1.17.1 and @pdf-lib/fontkit 1.1.1 (lockfile included), with licensed DejaVu Sans/Bold/Mono fonts. Export code is lazy-loaded. No backend dependency or migration added; existing V1–V3 remain unchanged. Production adds SIGNUP_ENABLED=false by default. Removed obsolete backend seed configuration; old environment keys are unused and may be removed from private files. No private secrets belong in the archive.

See VERIFICATION.md for actual test counts and failures, and DEPLOYMENT_READY.md for exact Windows CMD startup, backup, verification and later SMTP enablement instructions. The runtime acceptance gates have not passed in this environment; this is not a production-ready claim.

## Added, modified and removed files

The following inventory compares this release with the supplied CoEdit-updated(1).zip.

### Added

- `frontend/public/fonts/DejaVuSans-Bold.ttf`
- `frontend/public/fonts/DejaVuSans.ttf`
- `frontend/public/fonts/DejaVuSansMono.ttf`
- `frontend/public/fonts/LICENSE.txt`
- `frontend/src/utils/pdfExport.ts`
- `frontend/tests/pdf.test.ts`
- `scripts/cleanup-legacy-seed.py`

### Modified

- `.env.example`
- `BENCHMARKS.md`
- `CHANGES.md`
- `DEPLOYMENT_READY.md`
- `README.md`
- `SECURITY.md`
- `VERIFICATION.md`
- `backend/coedit-app/src/main/java/dev/coedit/AccountController.java`
- `backend/coedit-app/src/main/java/dev/coedit/AuthController.java`
- `backend/coedit-app/src/main/java/dev/coedit/ProductionSafety.java`
- `backend/coedit-app/src/main/resources/application.yml`
- `backend/coedit-app/src/test/java/dev/coedit/AccountLifecycleTest.java`
- `backend/coedit-app/src/test/java/dev/coedit/AccountSecurityTest.java`
- `backend/coedit-app/src/test/java/dev/coedit/PersistenceIntegrationTest.java`
- `compose.production.yaml`
- `compose.yaml`
- `frontend/package-lock.json`
- `frontend/package.json`
- `frontend/src/App.tsx`
- `frontend/src/Editor.tsx`
- `frontend/src/components/dialogs/AppDialogs.tsx`
- `frontend/src/components/dialogs/DeleteAccount.tsx`
- `frontend/src/features/sharing/ShareForm.tsx`
- `frontend/src/features/workspaces/InviteForm.tsx`
- `frontend/src/pages/AuthPage.tsx`
- `frontend/src/styles/components.css`
- `frontend/src/ui.tsx`
- `frontend/tests/render-smoke.tsx`
- `load-tests/collaboration.js`
- `scripts/acceptance.mjs`
- `scripts/init-env.py`
- `scripts/ux-browser.mjs`
- `scripts/verify-local.sh`

### Removed

- `backend/coedit-app/src/main/java/dev/coedit/DemoSeed.java`
