# CoEdit

A collaborative block-editor prototype using Java 21 / Spring Boot, PostgreSQL, Redis, React and TypeScript. Account verification, password recovery and production configuration are implemented; it is **not certified production-ready**.

## Start a local stack

Requirements: Docker Engine with Compose, Node 24/npm, Python 3. Java 21 is needed for host-side Gradle commands; the Docker builder includes it.

```sh
python3 scripts/init-env.py
docker compose -f compose.yaml -f compose.test.yaml up --build -d --wait --wait-timeout 180
```

Open http://localhost:8088. Register, open the captured email at http://localhost:8025, verify your email, log in and create a workspace. No backend demo accounts or predefined credentials are created. Keep private `.env` files out of Git. The landing page's browser demo uses local storage/BroadcastChannel, independently of authenticated server collaboration.

## Latest update

Gear-only personal settings, nested Back navigation, an 11-character signup/reset minimum (login accepts any nonempty password), wider/comfortable editor modes, supported block toolbar, anchored collaborator colors/follow navigation, document exports, owner-only Trash/restore and transactional account anonymization are implemented. Logout now revokes all account sessions. Inline rich text, alignment, collaborative undo and typing indicators remain explicitly deferred; no fake controls are exposed.

Windows Docker Desktop upgrade and test commands are at the top of [DEPLOYMENT_READY.md](DEPLOYMENT_READY.md). V3 is additive; preserve the existing Compose project and volumes. Your previously tested registration/verification/login is baseline evidence, not a claim that this new version has passed Docker acceptance.

## Verification status

[VERIFICATION.md](VERIFICATION.md) records actual results for the latest implementation. Engine/storage tests and production compilation are distinct from integration acceptance. Docker/Testcontainers, actual server collaboration, restart/failover/persistence, authenticated browser workflows, live monitoring, and load results still require a capable environment. No service benchmark or production-readiness claim is made.

```sh
npm ci --prefix frontend
npm run format:check --prefix frontend
npm run lint --prefix frontend
npm test --prefix frontend
npm run test:render --prefix frontend
npm run build --prefix frontend
(cd backend && ./gradlew --no-daemon spotlessCheck test bootJar)
```

The full test command intentionally fails if Docker is unavailable; integration tests are not skipped. `bash scripts/verify-local.sh` runs disposable-stack acceptance, including failure tests, browser checks, monitoring and k6. It requires free local ports, a working Docker daemon, supported Chromium libraries and k6. See [DEPLOYMENT.md](DEPLOYMENT.md).

## Source layout

- `frontend/src/App.tsx`: route selection only.
- `pages/`: authentication, public document and workspace composition.
- `components/`: dialogs, command palette and shared layout.
- `features/`: editor toolbar/canvas, workspaces, comments, history and sharing.
- `hooks/`: application orchestration, document library loading, collaboration lifecycle and UI state.
- `api/`, `types/`, `utils/`: HTTP boundary, shared types and display/permission helpers.
- `styles/`: ordered base, page, layout, editor, component, theme and responsive rules.
- `backend/coedit-crdt`: deterministic engine; `backend/coedit-app`: transport, security and persistence.

Existing `SyncClient` retains WebSocket/offline/outbox semantics. Hooks own React lifecycle, not the wire protocol. The Java package boundaries remain unchanged to avoid unnecessary architecture churn. Use frontend Prettier and backend Spotless to maintain formatting.

## Known limitations

No collaborative undo, block moves, inline rich-text marks, safe tombstone garbage collection, SSO/MFA, per-device session management, or deployed tracing collector. Snapshot restore creates new block IDs; delayed edits to removed blocks remain invisible. Browser storage is not a backup. Deployment needs TLS, secret management, backups and independent runtime/security review.

See ARCHITECTURE.md, CRDT_DESIGN.md, OFFLINE_SYNC.md, SECURITY.md and BENCHMARKS.md.

Start with [DEPLOYMENT_READY.md](DEPLOYMENT_READY.md) for SMTP, existing-user migration, production Compose, HTTPS/WSS, backups and release checks. [CHANGES.md](CHANGES.md) lists the implementation and changed files.

## Latest release boundary

PDF export, focused navigation/menu fixes, semantic Danger Zone styling and automatic transactional deletion of owned resources are implemented. Mixed-ownership workspaces block deletion before mutation. Production signup defaults disabled until real SMTP is configured and tested. External delivery is intentionally postponed. See VERIFICATION.md for current measured test counts and unexecuted Docker/browser gates; this is not a production-readiness claim.
