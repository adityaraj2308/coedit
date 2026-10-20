# Latest UX/account/Trash upgrade — Windows Docker Desktop

This source update is ready for **your local acceptance testing**, not certified for production deployment. Your successful Docker registration, Mailpit verification and login on the preceding version are user-reported baseline evidence. They do not verify the new V3 migration or new features.

## Rebuild without losing data (Windows CMD)

Extract this archive into a new directory and copy your existing private `.env` into it. Keep the same Compose project name/directory name as your existing installation, or explicitly set `COMPOSE_PROJECT_NAME` to the existing name shown by `docker compose ls`. Changing project names creates different volumes and can appear to lose data. Do not run `down -v`, remove volumes, or reinitialize the database.

Run these commands from the extracted `coedit` directory, against your existing stack:

```bat
docker compose ls
docker compose ps
if not exist backups mkdir backups
docker compose exec -T postgres pg_dump -U coedit -d coedit -Fc > backups\coedit-before-v3.dump
docker compose stop frontend backend-a backend-b
docker compose -f compose.yaml -f compose.test.yaml up --build -d --wait --wait-timeout 180
docker compose logs --tail=100 backend-a backend-b
start http://localhost:8088
start http://localhost:8025
```

Check the backup command exited successfully and the dump is nonempty before stopping services. Existing `.env` and PostgreSQL/Redis volumes are preserved. `compose.test.yaml` only adds loopback backend ports for acceptance. For a brand-new local installation only, run `python scripts\init-env.py` before startup; it refuses to overwrite an existing `.env`.

V3 adds nullable `documents.deleted_at` and `users.deleted_at` plus an index. It does not delete or rewrite existing document content. Stop **both** old backend nodes during upgrade: old versions do not understand Trash and must not serve traffic against the new behavior. Flyway serializes migration startup. Test upgrades and backup restoration on a disposable copy first. Do not downgrade to a pre-V3 server after using Trash/account deletion.

## Run acceptance in Windows CMD

Use a separate test Compose project with fresh test credentials/volumes when running destructive failure tests. Tests create disposable accounts/documents and deliberately restart/kill services. Do not run failure testing against a production or actively used stack. Requires Docker Desktop in Linux-container mode, Python, Node 24/npm and Chromium system support.

```bat
scripts\verify-windows.cmd
```

The script preserves volumes and fails on any failed gate; it does not claim visual review or load verification. Individual commands:

```bat
npm ci --prefix frontend
npm ci --prefix scripts
npm test --prefix frontend
npm run test:render --prefix frontend
npm run format:check --prefix frontend
npm run build --prefix frontend
docker compose -f compose.yaml -f compose.test.yaml --profile test run --rm tests gradle --no-daemon test bootJar spotlessCheck
node scripts\acceptance.mjs
set FAILURE_TESTS=1
node scripts\acceptance.mjs
set FAILURE_TESTS=
set NODE_A=http://localhost:8082
node scripts\auth-acceptance.mjs
set NODE_A=
node scripts\node_modules\playwright\cli.js install chromium
node scripts\auth-browser.mjs
node scripts\ux-browser.mjs
node scripts\observability-check.mjs
```

For host Java 21 instead of the test container: `cd backend`, then `gradlew.bat --no-daemon spotlessCheck test bootJar`, then `cd ..`. Testcontainers still requires Docker. For the demo browser audit, serve `frontend/dist` on `127.0.0.1:5173` in a second CMD window (`python -m http.server 5173 --bind 127.0.0.1 --directory frontend/dist`), then run `node scripts\browser-audit.mjs`.

For load tests, register and verify a dedicated disposable test account in Mailpit. No built-in credentials exist. In Windows CMD:

```bat
if not exist .verification mkdir .verification
set LOAD_EMAIL=your-verified-test-email
set LOAD_PASSWORD=your-test-account-password
set USERS=10
set DURATION=60s
k6 run --summary-export .verification\k6-summary.json load-tests\collaboration.js
set LOAD_PASSWORD=
```

The test creates its own workspace/documents. Use disposable test data and remove it through account deletion afterward. No benchmark numbers have been measured here.

## Acceptance criteria for this update

- All Java/frontend tests and production builds exit zero, including 19 database integration methods on real PostgreSQL/Redis Testcontainers.
- Only the profile gear opens settings; keyboard Tab/Enter work. Nested settings/creation flows have Back; Close dismisses the flow. Unsaved form edits prompt before dismissal.
- Password registration/reset accepts 11 characters, rejects 10 and overlong UTF-8 values without truncation. Mailpit verification/resend/reset and SMTP configuration continue working.
- Block formats, checklist state and concurrent text persist and converge; cursor/selection anchors stay correct through Unicode, deletion, duplicate/out-of-order operations, offline/reconnect and switching documents. Two distinct users must be exercised, not just two demo tabs.
- TXT/Markdown/PDF downloads contain the current requested document and local edits. Unauthorized online export fails. No shared state changes during export.
- Trash immediately denies backend access and closes active document sessions through existing authorization checks. Only the actual document owner can trash/restore/purge. Restoration keeps operations, snapshots, comments, permissions and metadata; revoked public links stay revoked.
- Account deletion requires the current password and exact DELETE, automatically deletes owned workspaces/documents and refuses mixed ownership atomically, anonymizes the profile and invalidates JWT/WebSocket access. No collaborator-owned content is implicitly removed.
- Logout ends all account sessions. Expiry/revocation gives feedback. Browser-tab account changes cannot leave an old account client running.
- Manually inspect both themes, keyboard/focus, cursor alignment/selection overlays, all responsive widths, loading/errors, and overlapping collaborator labels. SSR is not a visual/browser audit.

## Deletion/retention policy and remaining limits

Account deletion removes memberships, explicit permissions, invitations involving the address/creator, created share links, mentions, favorites, recents and verification/reset tokens. The user row becomes a non-login tombstone with a generated non-deliverable address, random unusable password, “Deleted account” display name and revoked session version. Actor UUIDs, authored content, comments, operations, snapshots and audit entries in other users' documents remain to preserve collaboration/history. They may contain text the user previously entered; deletion is not automatic redaction of shared content. Existing backups retain their original data until the operator's retention policy expires them. Devices/downloads cannot be remotely erased.

Owned workspaces and documents (including Trash) are deleted transactionally after the explicit shared-content warning and password/DELETE confirmation. A workspace containing documents owned by another user blocks the entire deletion; no partial deletion occurs. Ownership transfer is not implemented. Trash has no automatic expiry. Purge permanently removes the document and its dependent content/history through existing foreign keys; audit records may retain an action with a null document reference.

Logout revokes **all sessions** using the existing account session-version mechanism. Backend authorization is checked on every protected request/WebSocket message, and idle sockets are revalidated within the existing 15-second sweep. UI role/access metadata refreshes on reconnect/focus and at 15-second intervals while open; pending offline operations remain locally stored if access is revoked and are not uploaded.

Inline bold/italic/underline/strike/highlight, alignment, collaborative undo/redo, typing indicators are **not implemented**. The existing CRDT uses irreversible tombstones and block-level registers; reliable rich text/undo need a separately tested operation design. Native textarea undo is blocked to avoid overwriting merged remote edits. Only supported block-format controls/shortcuts are exposed. Presence does not contain typing activity; cursor motion is not mislabeled as typing. Cursor colors reuse the original four-color palette, so colors repeat for larger groups and names disambiguate them.

The production Docker/SMTP/TLS architecture is unchanged. This release adds SIGNUP_ENABLED (production defaults false), pdf-lib and @pdf-lib/fontkit, and bundled DejaVu fonts with their license. No new migration beyond V3 is needed. No deployment was performed. Continue with the existing setup below after the local acceptance gates pass.

---

# CoEdit deployment preparation

Nothing has been deployed. Configuration and source changes are implemented, but this is **not a production-readiness certification**. Run the runtime gates in VERIFICATION.md before public release.

## Local Docker Desktop startup

Open the extracted `coedit` folder in VS Code. Start Docker Desktop and run these commands in that folder:

```sh
python3 scripts/init-env.py
docker compose up --build -d --wait --wait-timeout 180
```

On Windows, use `python` if `python3` is unavailable. Open **http://localhost:8088**, register, then open **http://localhost:8025** to read the captured verification email in Mailpit. Follow the link, select **Verify email**, and log in. Password reset uses the same local inbox. Mailpit does not deliver to real mailboxes; never expose it publicly.

The browser demo remains available without registration and uses browser-local persistence and BroadcastChannel. Backend demo seeding has been removed. Existing `.env` files are not overwritten.

Stop with `docker compose down`. Do **not** add `-v` unless you intend to delete the database volumes. Rebuild source changes with `docker compose up --build -d --wait`.

## Environment variables

| Variable | Meaning |
| --- | --- |
| DB_PASSWORD | Random database password; an existing volume retains its configured database password |
| JWT_SECRET | At least 32 random characters; rotation invalidates sessions |
| APP_ORIGIN | Exact browser origin with no path/trailing slash; local default `http://localhost:8088` |
| COOKIE_SECURE | False for local HTTP; production Compose forces true |
| SIGNUP_ENABLED | Production defaults false. Set true only after real SMTP delivery has been configured and tested. Local registration remains enabled. |
| SMTP_HOST / SMTP_PORT | Local `mailpit:1025`; production provider host and STARTTLS port |
| SMTP_USERNAME / SMTP_PASSWORD | Provider SMTP login and SMTP key, backend-only |
| SMTP_AUTH / SMTP_STARTTLS | Local false; production forces true |
| MAIL_FROM | Provider-verified sender, e.g. `CoEdit <hello@your-domain.example>` |
| VERIFY_MINUTES | Default 1440; allowed 1–10080 |
| RESET_MINUTES | Default 30; allowed 1–60 |
| DOMAIN | Production hostname only; production derives APP_ORIGIN as `https://${DOMAIN}` |
| ACME_EMAIL | Certificate contact address |
| GRAFANA_PASSWORD | Random dashboard password; no production dashboard host port |

Keep credentials out of `VITE_` variables, source files and Docker images. `.env*` is ignored except `.env.example`. On Linux, restrict environment-file access with `chmod 600`.

## Email delivery postponed until after deployment

No real provider is integrated or configured in this release. Local Mailpit remains at port 8025 on loopback and captures mail only. Production has no Mailpit service or port. Standard Spring SMTP configuration is retained for later setup.

Production defaults `SIGNUP_ENABLED=false`; registration returns an explicit closed-registration error. Existing login remains available, but reset/resend cannot deliver until SMTP is configured. Do not enable public registration merely to bypass this gate. Later, configure SMTP host/port/authentication/STARTTLS and a verified sender using backend environment variables; test verification, reset, expiry, resend and delivery failures to controlled mailboxes. Only then set `SIGNUP_ENABLED=true` and recreate both backend nodes. Do not add credentials to source or VITE variables. No provider delivery is claimed.

Email is queued after database commit in a bounded in-memory executor. SMTP timeouts are configured. Failures increment `account_email_delivery_failures_total` without logging provider exceptions, addresses, passwords or tokens. A process crash can lose queued mail; requesting another link after 60 seconds is the recovery path. There is no durable mail outbox or guaranteed automatic retry. Responses are deliberately neutral and do not disclose account existence or delivery failures. Resending replaces older links.

## Existing users and V2 migration

`V2__verified_accounts.sql` is additive: it retains all accounts, workspaces, documents, memberships, comments and history. V1 is unchanged. Existing users become **unverified**, and old JWTs are rejected because they lack a session-version claim.

Before rollout, back up the database, rehearse the upgrade on a restored copy, and tell existing users to use **Resend verification** with their existing email, verify, then log in. There is no silent grandfathering or deletion. Users without mailbox access require an independently verified administrative support process; no insecure bypass is supplied. Historical local seed accounts also need Mailpit verification, or use a fresh disposable development stack. Never delete real volumes to fix login problems.

Stop **both old backend nodes** before upgrading. Do not mix old and new authentication versions. Flyway serializes migration between new nodes, but old binaries would retain old authentication policy. Do not edit applied migrations. Plan rollback with an application/schema-compatible backup.

## Production configuration (prepare now, deploy only after validation)

Use a Docker-capable Linux host, a domain pointing to it, inbound TCP 80/443 (UDP 443 optional), and outbound DNS/HTTPS/SMTP. An **unmeasured starting estimate** is 2 CPU cores and 4 GiB RAM for the two backend nodes, database and monitoring; measure your workload before choosing capacity.

Create a private `.env.production` with random database/JWT/Grafana secrets, your domain, certificate email, SIGNUP_ENABLED=false, and SMTP placeholders until delivery is intentionally configured. Review every value; do not copy local Mailpit settings. Production Compose forces secure cookies and the HTTPS origin; enabling public signup additionally requires SMTP TLS, and the backend fails closed for unsafe explicit production settings.

`compose.production.yaml` is standalone. It contains the existing application stack plus Caddy TLS ingress and excludes Mailpit/test services. Do **not** combine it with `compose.yaml` or `compose.test.yaml`.

```sh
docker compose --env-file .env.production -f compose.production.yaml config --quiet
docker compose --env-file .env.production -f compose.production.yaml build
```

Only after you decide to deploy and release checks pass:

```sh
docker compose --env-file .env.production -f compose.production.yaml up -d --wait --wait-timeout 180
```

Caddy obtains TLS certificates and proxies WebSocket upgrades; the browser automatically uses WSS over HTTPS. Only Caddy exposes ports. PostgreSQL, Redis, backend/actuator, nginx and monitoring have no production host ports. nginx trusts client IP forwarding only from Caddy at `172.30.60.2`. If that subnet conflicts with the host, change the edge subnet/address and `infra/nginx.production.conf` together. Never expose internal services directly or join untrusted containers to their networks.

Keep PostgreSQL and Caddy volumes persistent. The production project uses a separate database volume from Docker Desktop/local development; it does not silently inherit local data. Transfer through explicit backup/restore only. Do not restore development/test seed accounts into production: Removing the seeder does not erase existing accounts already in a backup. Audit the source data and require no seeded privileged users before release. No certificate issuance, cloud deployment or TLS/WSS runtime validation was performed here.

## Backup and restore

Backups contain private data: restrict access, encrypt stored/off-host copies, and never commit them. Run on the Docker host:

```sh
mkdir -p backups
chmod 700 backups
docker compose --env-file .env.production -f compose.production.yaml exec -T postgres pg_dump -U coedit -d coedit -Fc > backups/coedit.dump
chmod 600 backups/coedit.dump
```

Inspect the dump with `pg_restore --list` using PostgreSQL client tools and rehearse restoration on a separate staging database. For an intentional replacement restore, take a fresh backup of the target first, stop writes, and run:

```sh
docker compose --env-file .env.production -f compose.production.yaml stop backend-a backend-b
docker compose --env-file .env.production -f compose.production.yaml exec -T postgres pg_restore -U coedit -d coedit --clean --if-exists --no-owner --exit-on-error < backups/coedit.dump
docker compose --env-file .env.production -f compose.production.yaml up -d --wait
```

`--clean` replaces the target database's application objects. Verify the target and backup before use. Validate login, permissions, document state/history and convergence after restore. Redis Pub/Sub is disposable; PostgreSQL is authoritative. No backup/restore execution is claimed.

## Build and acceptance commands

```sh
npm ci --prefix frontend
npm ci --prefix scripts
npm run format:check --prefix frontend
npm run lint --prefix frontend
npm test --prefix frontend
npm run test:render --prefix frontend
npm run build --prefix frontend
(cd backend && ./gradlew --no-daemon spotlessCheck test bootJar)
sh scripts/audit-core.sh
```

For disposable-stack acceptance, install Docker/Compose, Node 24, Python, curl, k6 and supported Chromium OS dependencies, then run `bash scripts/verify-local.sh`. On Ubuntu, browser dependencies can be installed with `node scripts/node_modules/playwright/cli.js install --with-deps chromium`. Required free ports: 8088, 8081, 8082, 8025, 9091, 3000 and 5173. This script stops its verification project and preserves its volumes on exit. Keep local Mailpit SMTP settings for testing; never send acceptance emails through a real provider.

Success criteria:

- All unit and all 19 Testcontainers methods execute successfully; no skipped/disabled gates.
- Signup grants no session; unverified/legacy JWTs cannot access protected REST/WebSocket routes. Verification/reset expiry, reuse and resend cooldown work. Password reset revokes old sessions on both nodes and existing sockets (messages/broadcasts revalidate; idle sockets recheck within 15 seconds).
- Mailpit-backed API/browser flows pass, while external provider delivery remains a separate public-launch gate.
- Original two-node concurrency, duplicate/out-of-order operations, offline/reconnect, restart persistence and failover tests pass. Connected editor downgrade and member removal reject further access.
- Browser demo and authenticated UI pass at phone/tablet/desktop widths, with keyboard focus, light/dark themes, loading/empty/error states, title/settings, presence, comments, history, workspace controls, invitations and sharing manually reviewed.
- Production cookies/origin/CSRF, HTTPS/WSS, public-port isolation, migration and backup restore pass. Security scans are reviewed, monitoring/alert routing configured, and k6 produces actual measured results meeting thresholds.

Tracing has no configured collector/exporter. No service benchmark or capacity result is claimed.

## Troubleshooting

- **Unverified login:** use Mailpit locally or resend to the real mailbox. V2 intentionally requires historical users to verify.
- **No email:** check SMTP credentials, verified sender, STARTTLS, outbound firewall and provider limits. Watch delivery-failure metrics, wait one minute and resend. Use only the latest link.
- **Expired/used link:** request a new one; already-verified users can log in. Email scanners do not consume verification links because confirmation requires a POST button action.
- **Origin rejected:** scheme, host and port must match exactly; no trailing slash. Production derives the origin from DOMAIN.
- **Database password changed:** an existing PostgreSQL volume retains its old database password. Restore matching configuration or deliberately rotate the database credential; do not delete the volume.
- **Unhealthy backend:** inspect backend logs for database/Redis/migration errors. Never share logs containing secrets publicly.
- **TLS failure:** check DNS and ports 80/443, Caddy logs and persistent certificate storage.
- **Owner/member cannot leave:** ownerless workspaces and orphaned document ownership are blocked. Ownership transfer is not implemented; deletion requires owner confirmation and destroys all workspace content.

## Legacy seed cleanup and credential hygiene

No backend users are seeded on startup. Existing rows are not silently erased during an upgrade. Back up and inspect exact identities and owned resources first. `python scripts/cleanup-legacy-seed.py --user-id <exact-legacy-UUID> --email <confirmed-address>` accepts only the two historical fixed UUIDs, authenticates with a password entered privately, checks the returned UUID/email, requires retyping the UUID, then invokes normal transactional account deletion. It never selects accounts by an email pattern. The operator must independently confirm that the historical identity was not repurposed for legitimate use. If that cannot be confirmed, do not run cleanup. Mixed ownership blocks cleanup until resolved; do not bypass database constraints.

Remove obsolete seed variables from private environment files. Any password or token exposed in an older commit, log, artifact or shared configuration must be rotated; removing source references does not revoke it. Invalidate affected sessions, audit access and, if needed, clean repository history in coordination with collaborators. No private credentials were created for this release.

## PDF export boundary

PDF export is lazy-loaded, entirely client-side and performs the same fresh online authorization check as TXT/Markdown for account documents. It snapshots visible local edits without changing the CRDT. Bundled fonts support common Latin/Greek/Cyrillic and symbols. Unsupported glyphs produce a clear error directing users to TXT/Markdown rather than silently losing text. CJK, complex-script layout and color emoji are not claimed. A4 layout wraps long lines, keeps ordinary paragraphs together where possible and includes page numbers. The optional PDF chunk is about 506 kB gzip; the editor does not load it until export.
