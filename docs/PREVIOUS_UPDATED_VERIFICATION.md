# Verification record — updated handoff

Validation date: 2026-10-19. This is a source delivery, not a production-readiness certification. The source was reconstructed from the attached pre-CI archive and the recorded changes; see CHANGES.md. The earlier pre-CI record is preserved as historical documentation in docs/PRE_CI_VERIFICATION.md.

## Actually tested

| Check | Actual result |
| --- | --- |
| Frontend Node tests | 18 passed, 0 failed, 0 skipped |
| Java unit tests | 14 passed: 7 AccountSecurityTest, 4 GuardFilterTest, 3 ConvergenceTest |
| Randomized CRDT checks | 1,000 TypeScript schedules and 1,000 standalone Java four-replica schedules passed |
| Java/TypeScript parity | Shared fixture passed |
| SSR checks | 21 assertions passed: 3 original and 18 across six account routes |
| Frontend production build | TypeScript and Vite passed |
| Frontend formatting/type check | Prettier and lint passed |
| npm dependency audits | Frontend and scripts each reported 0 vulnerabilities |
| Configuration | actionlint, local/test and standalone production Compose configuration rendering passed |
| Script syntax | JavaScript module checks and verify-local.sh shell syntax passed |
| Core preservation | Original CRDT, SyncClient, BrowserDemo, Java engine/tests, WebSocket handler, DocumentStore and V1 migration retained; original branding/theme files retained |

## Failed or unavailable gates

The full Java suite produced one PersistenceIntegrationTest initialization failure: **Could not find a valid Docker environment**. Its 12 database integration methods did not execute. Tests were not disabled, mocked away or marked skipped to conceal the limitation. Focused account unit tests use test doubles; they do not verify database or SMTP integration.

A later offline Gradle invocation failed because three plugin/dependency artifacts were not cached. An online retry stalled and was interrupted. Two subsequent offline retries failed while reading Gradle temporary binary dependency data (offset 6548), including after clearing that temporary cache. The final combined backend unit/build/format gate therefore did not pass in this environment. Existing JUnit XML records establish the 14 passing unit tests above; they do not establish a successful final combined gate. A generated boot JAR exists, but a repeatable final backend production build and Spotless gate remain to be confirmed in CI.

There is no usable Docker daemon here. Container image builds, clean startup, PostgreSQL/Redis integration, real Mailpit delivery, authenticated API/WebSocket acceptance, migration execution, persistence across restart, two-node convergence, failover, runtime permissions, observability and load tests are **not verified**. Compose rendering checks configuration only.

Playwright Chromium installation failed with an invalid/truncated download (end-of-central-directory signature missing), followed by a download-lock error. No browser run is claimed. SSR checks do not establish visual quality, keyboard interaction, responsive behavior or interactive accessibility. Real provider SMTP delivery, public DNS/TLS/WSS, backup restoration and the Trivy database-backed security scan also await a capable runner. No benchmark numbers were measured.

## Commands executed

From the repository root:

```sh
npm ci --prefix frontend
npm ci --prefix scripts
npm run format:check --prefix frontend
npm run lint --prefix frontend
npm test --prefix frontend
npm run test:render --prefix frontend
npm run build --prefix frontend
npm audit --prefix frontend --audit-level=high
npm audit --prefix scripts --audit-level=high
sh scripts/audit-core.sh
actionlint .github/workflows/ci.yml
bash -n scripts/verify-local.sh
# Each project .mjs module was checked with node --check.
docker-compose -f compose.yaml -f compose.test.yaml config --quiet
docker-compose -f compose.production.yaml config --quiet
node scripts/node_modules/playwright/cli.js install chromium
```

Compose used a standalone CLI with placeholder environment variables, not a running Docker service. Browser installation used a writable temporary/download directory. Java used locally installed Java 21 and Gradle 8.14.3 because the system Java installation was incomplete. Local proxy/runtime settings are not included in the source archive. Exact Gradle arguments, from backend/:

```sh
gradle --no-daemon --max-workers=2 --no-watch-fs -Dorg.gradle.native=false spotlessApply test bootJar spotlessCheck --continue
gradle --no-daemon --max-workers=2 --no-watch-fs -Dorg.gradle.native=false --offline :coedit-app:test --tests dev.coedit.AccountSecurityTest --tests dev.coedit.GuardFilterTest :coedit-crdt:test :coedit-app:bootJar spotlessCheck
gradle --no-daemon --max-workers=2 --no-watch-fs -Dorg.gradle.native=false :coedit-app:test --tests dev.coedit.AccountSecurityTest --tests dev.coedit.GuardFilterTest :coedit-crdt:test :coedit-app:bootJar spotlessCheck
```

The offline command was repeated twice after the online retry; both repeats encountered the temporary binary-store failure described above. No repository test or gate was weakened to work around it.

## Required CI/local acceptance

GitHub Actions retains full Testcontainers, browser and multi-node acceptance gates and adds real Mailpit account flows. It does not turn their failures into success. On a Docker-capable Linux host with Java 21, Node 24, browser system dependencies and k6 installed:

```sh
(cd backend && ./gradlew --no-daemon spotlessCheck test bootJar)
bash scripts/verify-local.sh
```

Success requires zero failing tests; actual registration/verification/reset email flows; two replicas converging through concurrent/offline/reconnect/restart/failover scenarios; VIEWER/COMMENTER content edits rejected; removed/downgraded users losing access; monitoring checks and load thresholds passing. Preserve actual CI evidence and update this record. Manual visual/keyboard review, production TLS/provider delivery and restore rehearsal remain separate deployment acceptance steps described in DEPLOYMENT_READY.md.
