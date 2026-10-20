# Verification record

Pre-CI cleanup, 2026-10-08. These results describe this source tree, not a deployed service. No production-readiness claim is made.

## Actually executed

| Check | Result |
| --- | --- |
| Frontend Node tests | 17 passed; 0 failed, 0 skipped |
| Java unit tests | 6 passed: 3 GuardFilter tests and 3 convergence tests |
| Randomized CRDT checks | 1,000 TypeScript schedules; 1,000 Java schedules in the unit suite; standalone Java audit of 1,000 four-replica schedules passed |
| Cross-language parity | Shared Java/TypeScript fixture passed |
| SSR smoke checks | 3 assertions passed: landing, editor blocks, escaped content |
| Refactor equivalence | 14 temporary before/after route SSR comparisons matched; not browser tests |
| Stylesheet extraction | Concatenated split files matched the original stylesheet before formatting |
| Frontend production build | TypeScript check and Vite build passed |
| Backend production build | bootJar passed; Spotless passed |
| Dependency audits | Frontend and script npm audits reported 0 vulnerabilities |
| Configuration | actionlint passed; Compose configuration rendering passed; shell/JavaScript syntax and YAML/JSON parsing passed |

## Commands

Commands run from the repository root unless noted. Java validation used Java 21 and Gradle 8.14.3; the generated wrapper pins the same Gradle release. The environment required a local JDK installation, writable temporary directory and proxy settings; these machine-specific settings are not part of this repository.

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
```

Backend Gradle task arguments actually executed (from `backend/`, using the locally installed Gradle 8.14.3):

```sh
gradle --no-daemon --max-workers=2 --no-watch-fs -Dorg.gradle.native=false --continue test bootJar spotlessCheck wrapper --info
gradle --no-daemon --max-workers=2 --no-watch-fs -Dorg.gradle.native=false --offline :coedit-app:test --tests dev.coedit.GuardFilterTest :coedit-crdt:test :coedit-app:bootJar spotlessCheck
```

The first command failed at Testcontainers initialization; the second, explicitly limited unit/build gate passed. It does not replace the full CI command:

```sh
(cd backend && ./gradlew --no-daemon spotlessCheck test bootJar)
actionlint .github/workflows/ci.yml
bash -n scripts/verify-local.sh
docker-compose -f compose.yaml -f compose.test.yaml config --quiet
```

Compose rendering used a standalone Compose binary and development placeholder variables; it did not start containers. All `.mjs` scripts, the load script and service worker were checked with `node --check`. Configuration files were parsed with Python YAML/JSON readers.

## Awaiting a capable runner

The full Java suite reported one `PersistenceIntegrationTest` initialization failure: **Could not find a valid Docker environment**. Its six test methods did not execute. No tests were marked skipped or disabled to conceal this limitation.

Docker image builds, clean stack startup, PostgreSQL/Redis integration, authenticated API/WebSocket acceptance, cross-node collaboration, restart persistence, failover/reconnect, live observability and load tests remain unverified. Chromium could not run in the supplied environment; browser workflows, visual appearance, responsive behavior and interactive accessibility remain unverified. SSR assertions do not establish those results. No throughput or latency benchmark was measured.

GitHub Actions retains the full Java/Testcontainers, browser and two-node stack gates, and now runs the standalone parity audit explicitly. Trivy is configured to fail on HIGH/CRITICAL findings, including unfixed findings; its database-backed scan was not executed here. Browser automation covers the existing demo audit; authenticated browser journeys still require manual acceptance as documented in DEPLOYMENT.md.

On Docker-capable Linux, run `bash scripts/verify-local.sh` with Chromium dependencies and k6 installed. Success means all commands exit zero, replicas converge through the acceptance scenarios, permission assertions pass, monitoring checks pass, and k6 thresholds pass. Preserve its generated local evidence for review. This record must be updated with actual CI results before claiming those behaviors are verified.
