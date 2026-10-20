# Three targeted UI fixes — 20 October 2026

Baseline: the attached CoEdit-final-local-testing(1).zip. No dependencies, Docker configuration, authentication logic, account deletion, CRDT implementation, text sync, storage protocol, branding or unrelated product behavior were changed.

## Changes

1. Login: a CSS rule supplies 16px between the password field and the immediately following primary button. Existing link spacing, fields, button dimensions and authentication code are unchanged.
2. Create Workspace: the existing Back action moves inside the header, above the heading, only for this modal. Close stays top-right. Other modal header layouts and navigation handlers are unchanged.
3. Document title: Left/Center/Right icon controls, selected-state and keyboard labels. Only the title is aligned; body formatting/renaming remain unchanged. Owners/editors can save alignment; viewers/commenters can see it but cannot change it. Save failure is explicit and restores the committed display. Title metadata changes require connectivity; offline text editing remains unchanged.

## Persistence and collaboration

V4__document_title_alignment.sql adds a constrained `title_alignment` column defaulting to `left` and a monotonic `title_alignment_version` defaulting to 0. Existing documents keep their content and default to Left. Flyway applies V4 on startup; do not edit already-applied migrations or delete volumes.

PUT /api/documents/{id}/title-alignment accepts `{ "alignment": "left" | "center" | "right" }`, uses the existing edit authorization, locks the document and updates only these two fields. Concurrent writes use last database-committed value. Versions prevent delayed HTTP responses from reverting newer metadata. Document reads, list cache, public-link reads and PDF export carry alignment. Authenticated open documents refresh metadata every two seconds and on focus/reconnect; this is REST metadata propagation, not a new WebSocket frame. Metadata does not change CRDT content or revision. Cached metadata retains the last known alignment for offline reopening; reconnect fetches the authoritative value. Browser demo uses its own local setting and storage events, with no server requests.

PDF aligns every title line inside the existing page margins. Body text remains left-aligned. Fonts, formats and export authorization are preserved.

## Verification actually executed

- Frontend: **30 passed, 0 failed, 0 skipped**.
- SSR: **44 assertions passed**, including title positions/selected controls/read-only defaults and Create Workspace header order.
- Java: **25 main/test source files compiled** with Java 21, **20 unit tests passed**, no failures/skips, using the existing cached-dependency fallback. This is not a full Gradle/Boot JAR claim.
- CRDT: **1,000 TypeScript schedules and 1,000 standalone Java schedules passed**, plus Java/TypeScript parity and existing unit convergence coverage.
- Frontend TypeScript/Vite production build and Prettier check passed. Existing lazy PDF chunk size warning remains.
- PDF fixtures: left/center/right title positions validated by extracted text coordinates; title start x positions 56, 214.249 and 372.499 points respectively. Body starts at x=56 for all three. Centered fixture visually inspected. Export leaves source CRDT snapshot unchanged.
- Updated acceptance/browser JavaScript passes `node --check`.
- Archive comparison verified unchanged CRDT, SyncClient, storage, demo engine, auth/security/account deletion, DocumentStore, CollaborationSocket, Docker files, Landing and favicon.

Commands run from the project root:

```sh
npm ci --prefix frontend
npm run format --prefix frontend
npm test --prefix frontend
npm run test:render --prefix frontend
npm run build --prefix frontend
npm run format:check --prefix frontend
node --check scripts/acceptance.mjs
node --check scripts/ux-browser.mjs
JAVA_TOOL_OPTIONS="-Djava.io.tmpdir=$PWD/../../.runtime/tmp" python3 scripts/verify-java-cache.py --jdk ../../.runtime/amazon-corretto-21.0.12.12.1-linux-x64 --gradle-home ../../.runtime/gradle-home
sh scripts/audit-core.sh
```

The Java/core commands used the environment's Java 21 installation, writable temporary directory and cached dependencies. On a normal machine use the existing Gradle or Docker test commands below. The initial frontend build lacked installed PDF packages; `npm ci` restored the unchanged lockfile dependencies and the final build passed.

## Not executable here

`docker compose version` fails because Docker is not installed. `node scripts/ux-browser.mjs` with writable TMPDIR/PLAYWRIGHT_BROWSERS_PATH fails because Chromium's headless executable is missing. Therefore **no live browser spacing/mobile checks, real database migration/persistence, two-user UI propagation, server restart or full-stack integration result is claimed**. There are now **21 database integration methods**, including two new alignment cases, compiled but not executed. The new cases test all three values, unchanged content, authorization, invalid input and concurrent transactions. Acceptance scripts add concurrent writes through different nodes, reads by multiple users, restart retention, browser refresh, login spacing and modal geometry. Existing tests remain intact.

The previous full Gradle environment limitation remains; backend production packaging must run locally/CI. No new deployment, SMTP setup or benchmarks were attempted.

## Exact Windows CMD upgrade/start commands

Extract this archive. Copy your existing private `.env` into its `coedit` folder and use the **same Compose project name** as the existing installation so the existing volumes are reused. Run from that folder. If the directory name differs, first set `COMPOSE_PROJECT_NAME` to the actual existing project name shown by `docker compose ls`.

```bat
docker compose ls
docker compose ps
if not exist backups mkdir backups
docker compose exec -T postgres pg_dump -U coedit -d coedit -Fc > backups\coedit-before-title-alignment.dump
```

Check the backup succeeded and is nonempty, then:

```bat
docker compose stop frontend backend-a backend-b
docker compose -f compose.yaml -f compose.test.yaml up --build -d --wait --wait-timeout 180
docker compose logs --tail=100 backend-a backend-b
start http://localhost:8088
start http://localhost:8025
```

Stop both backend nodes during the upgrade. V4 is additive and needs no data reset. Never run `down -v`. For a brand-new installation only, initialize `.env` with `python scripts\init-env.py` before startup.

Run full tests on a disposable testing installation, preserving volumes:

```bat
scripts\verify-windows.cmd
```

Or run the database/Java gate directly:

```bat
docker compose -f compose.yaml -f compose.test.yaml --profile test run --rm tests gradle --no-daemon test bootJar spotlessCheck
```

Acceptance: verify 16px login gap at desktop/mobile widths; Back above Create Workspace heading and Close top-right; create a workspace; open the same document as two users, change all alignments, wait for metadata refresh, refresh/reconnect, restart services and confirm the last alignment; export PDFs and confirm title alignment with unchanged body. Confirm viewer/commenter cannot write alignment. These remain local release gates, not completed environment checks.

## Changed files

### Added

- `THREE_UI_FIXES.md`
- `backend/coedit-app/src/main/resources/db/migration/V4__document_title_alignment.sql`
- `frontend/src/features/editor/DocumentTitle.tsx`
- `frontend/src/utils/titleAlignment.ts`
- `frontend/tests/titleAlignment.test.ts`

### Modified

- `VERIFICATION.md`
- `backend/coedit-app/src/main/java/dev/coedit/WorkspaceController.java`
- `backend/coedit-app/src/test/java/dev/coedit/PersistenceIntegrationTest.java`
- `frontend/src/components/dialogs/AppDialogs.tsx`
- `frontend/src/features/editor/DocumentCanvas.tsx`
- `frontend/src/hooks/useAppModel.ts`
- `frontend/src/pages/PublicDocumentPage.tsx`
- `frontend/src/styles/components.css`
- `frontend/src/styles/editor.css`
- `frontend/src/styles/pages/auth.css`
- `frontend/src/types/api.ts`
- `frontend/src/ui.tsx`
- `frontend/src/utils/pdfExport.ts`
- `frontend/tests/pdf.test.ts`
- `frontend/tests/render-smoke.tsx`
- `scripts/acceptance.mjs`
- `scripts/ux-browser.mjs`
