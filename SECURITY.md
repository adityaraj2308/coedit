# Security notes

BCrypt cost 12 protects passwords; registration bounds UTF-8 password bytes. HS256 JWTs validate issuer and expiry and use HttpOnly/SameSite cookies. Production requires Secure cookies, TLS and independently generated secrets. Logout clears the browser cookie, not a stolen JWT before its eight-hour expiry.

REST and WebSocket handlers recheck access. VIEWER cannot comment/edit; COMMENTER cannot edit content. Private documents require ownership/explicit access. UI permission helpers are not authorization. Broadcasts label and authorize the captured event document ID to avoid document-switch races.

Mutation origins, socket origins, request/message rates, HTTP bodies (including unknown-length requests), frames, operation batches and document capacity are bounded. Share/invitation tokens are random, hashed and expiring; public links are read-only. React renders user text without HTML injection. Nginx supplies CSP, nosniff, referrer, frame and permissions headers, including static-file routes.

Never expose backend, database, Redis or actuator ports publicly. Forwarded headers assume a trusted proxy. Redis needs a private network; no Redis TLS/authentication deployment is supplied. No SSO, MFA, per-device session management or independent penetration-test result is claimed.

The archive excludes secrets, generated outputs, local logs and machine paths. Dependency audits and CI scans do not prove runtime security. Full authorization/browser/container tests remain mandatory; tests are not skipped to accommodate the restricted environment.

## Account lifecycle and production preparation

Registration grants no session. Verification/reset tokens use 32 random bytes, SHA-256 storage, separate purposes, expiry and transactional single-use consumption. Only the latest token per user/purpose is accepted. Per-account database cooldowns are shared across nodes; existing IP/ingress rate limits remain. Public responses avoid account enumeration; asynchronous SMTP after commit avoids exposing provider timing. Provider exceptions, recipient details and tokens are not logged. Delivery is best effort, with resend after one minute as recovery.

JWT decoding checks verified state and session_version against PostgreSQL. Reset revokes old JWTs on both nodes and existing WebSocket validation paths. Idle sockets recheck within 15 seconds. Logout revokes all existing sessions using the database session version and clears the cookie; per-device-only revocation is not implemented. Reset does not silently verify an unverified account. Existing users must verify after V2; no data is deleted.

Production Compose forces HTTPS, Secure cookies, closed public registration by default, and SMTP STARTTLS when signup is enabled, and excludes tests/Mailpit. Only TLS ingress exposes ports. Redis remains unauthenticated inside the private Docker network; do not attach untrusted containers. Independent runtime security review and scans remain required.

Workspace member removal is owner-authorized or self-leave, blocks removing owners/document owners, removes explicit document permissions and pending invites, and serializes with document writes. Downloaded/local copies cannot be remotely erased. Removing explicit document permissions alone does not override access inherited through workspace membership; the UI explains this.

## UX update: deletion, Trash and sessions

Account deletion is authenticated, current-password checked, exact-DELETE confirmed, origin guarded and in the authentication rate-limit bucket. It locks the user, owned workspaces and owned documents, rejects workspaces containing another owner’s documents, deletes owned resources and then anonymizes the account in one transaction. Foreign-key checks serialize competing document creation with workspace removal. Post-commit permission events close collaborator sockets; every REST/WebSocket access still rechecks authorization. Resource creation/invitation acceptance shares that user lock. Profile tombstones preserve actor foreign keys; the JWT decoder excludes deleted accounts. See DEPLOYMENT_READY.md for retention details.

Trash is owner-only, serialized on the document row with operation appends, excluded from all normal document reads/search/public links/notifications/activity, and revokes share links. Restore does not recreate those links; purge separately requires DELETE. Export first rechecks document access online and serializes the local replica without mutations. Local caches and previously downloaded data cannot be recalled.

Logout increments session_version, invalidating all account JWTs; idle WebSockets are swept within 15 seconds. Native textarea undo is blocked because it can submit stale whole-block content over merged collaborator edits. No inline-format operations or new WebSocket frames were introduced. New security regression code is included; actual Docker/WebSocket execution status is in VERIFICATION.md.
