> Latest targeted update: see [THREE_UI_FIXES.md](THREE_UI_FIXES.md) for current 30 frontend tests, 44 SSR assertions, V4 migration, unchanged-core verification and unexecuted runtime gates. The report below records the preceding release.

# Final fixes verification — 20 October 2026

Source baseline: uploaded CoEdit-updated(1).zip, SHA256 `4a8475884f3993459fa8b741f34bca9e3c701aae6de2c2f1c41288e1a2c3cf16`. These results apply to this release, not earlier archives. This is a local Docker acceptance handoff, not a production certification.

## Actually passed

| Check | Actual result |
| --- | --- |
| Frontend Node suite | 27 passed, 0 failed, 0 skipped |
| Render smoke suite | 34 SSR assertions passed; not a browser test |
| Java cached-dependency compiler | All 25 main/test Java source files compiled with Java 21 |
| Java unit suite | 20 passed, 0 failed, 0 skipped, using the real JUnit launcher and existing cached dependencies |
| CRDT randomized tests | 1,000 TypeScript four-replica schedules and standalone 1,000 Java schedules passed; unit convergence tests also pass |
| Java/TypeScript parity | Cross-language fixture passed |
| Frontend production build | TypeScript and Vite passed; optional lazy PDF chunk 506.16 kB gzip triggers a size warning |
| Frontend formatting | Prettier check passed |
| Java formatting | Google Java Format completed successfully using cached formatter; normal Gradle Spotless gate remains blocked below |
| PDF | Generated seven-page A4 document, extracted Latin/Greek/Cyrillic and final paragraph successfully; first/last-page rendered inspection passed. Empty document and unsupported-glyph errors tested. No browser download is claimed. |
| Infrastructure static checks | actionlint, local+test and standalone production Compose config validation, Bash/JS/Python syntax passed |
| Dependency audit | npm audit frontend: 0 vulnerabilities |
| Preservation | 14 core/branding files byte-identical to baseline, including both CRDT source trees, SyncClient, storage, browser demo, Landing, base/theme styles, favicon, DocumentStore and CollaborationSocket. Brand function unchanged. |

The first Java run found an unstubbed count in a new mock-based test (18/19 passed); that fixture was fixed. Final Java result above includes the added closed-registration test. No test was removed or marked skipped to obtain passing results.

## Commands actually run

From the repository root unless otherwise noted:

```sh
npm install pdf-lib@1.17.1 @pdf-lib/fontkit@1.1.1 --prefix frontend
npm test --prefix frontend
npm run test:render --prefix frontend
npm run build --prefix frontend
npm run format --prefix frontend
npm run format:check --prefix frontend
npm audit --audit-level=high --prefix frontend
JAVA_TOOL_OPTIONS="-Djava.io.tmpdir=$PWD/../../.runtime/tmp" python3 scripts/verify-java-cache.py --jdk ../../.runtime/amazon-corretto-21.0.12.12.1-linux-x64 --gradle-home ../../.runtime/gradle-home
```

The relative runtime paths describe this execution environment, not a clean-clone prerequisite. Use your installed Java/Gradle or the provided Docker test container locally. From the workspace root, the following audit was run with Java 21 on PATH, JAVA_HOME/LD_LIBRARY_PATH pointing to that JDK and JAVA_TOOL_OPTIONS selecting writable temporary storage:

```sh
sh project/coedit/scripts/audit-core.sh
python3 .runtime/build.py --offline test bootJar spotlessCheck
```

The second command attempted the normal Gradle tasks through the environment's wrapper helper and FAILED before task execution: Gradle could not read its dependency-resolution binary store. It does not establish a backend production JAR or a passing full Gradle suite. Direct javac/JUnit fallback is separately identified above, never substituted silently into CI.

Static checks used the available standalone tools:

```sh
../../.runtime/actionlint .github/workflows/ci.yml
DB_PASSWORD=validation-placeholder JWT_SECRET=validation-placeholder-at-least-thirty-two-bytes GRAFANA_PASSWORD=validation-placeholder ../../.runtime/docker-compose -f compose.yaml -f compose.test.yaml config --quiet
DB_PASSWORD=validation-placeholder JWT_SECRET=validation-placeholder-at-least-thirty-two-bytes GRAFANA_PASSWORD=validation-placeholder DOMAIN=coedit.example ACME_EMAIL=operator@example.test ../../.runtime/docker-compose -f compose.production.yaml config --quiet
```

Every scripts/*.sh was checked with `bash -n`; scripts/*.mjs and load-tests/*.js with `node --check`; Python scripts with `ast.parse`. Generated PDF text was checked with pdftotext and PyMuPDF. Bundled pdftoppm could not load libpoppler.so.160, so rendered inspection used PyMuPDF.

## Attempted but blocked / not verified

- `docker compose -f compose.yaml -f compose.test.yaml up -d --build --wait`: command not found; no Docker CLI/daemon. No volume was reset or deleted.
- `node scripts/node_modules/playwright/cli.js install chromium` with writable TMPDIR and PLAYWRIGHT_BROWSERS_PATH: failed updating the browser installation lock. `node scripts/ux-browser.mjs` then failed because Chromium's headless executable does not exist. An earlier attempt without writable TMPDIR failed before launch. No browser or visual app acceptance result is claimed.
- Normal Gradle tasks failed on the environment dependency store as described above. Boot JAR, Docker images and full backend production packaging remain unverified.
- All 19 PersistenceIntegrationTest methods compile but have NOT executed here. They require PostgreSQL and Redis Testcontainers. Existing tests are retained, with updated deletion expectations and new cleanup/rollback cases.
- Full-stack authentication/Mailpit, REST/WebSocket authorization, multi-node editing, active-session deletion, offline replay after deletion, failover/restart/persistence, migrations, monitoring and browser accessibility/responsiveness remain runtime acceptance gates.
- No k6 service benchmark was run: no running backend stack or k6. No throughput, latency or concurrency numbers are claimed.
- Real SMTP delivery, cloud deployment, TLS/WSS, backups/restore and tracing collector are not configured or tested. Real provider setup is deliberately postponed; production signup defaults closed.

## Local acceptance and known boundaries

Run `scripts\verify-windows.cmd` on Docker Desktop, or `bash scripts/verify-local.sh` on a Docker-capable Linux host (export LOAD_EMAIL/LOAD_PASSWORD for a verified disposable account before the load gate). DEPLOYMENT_READY.md includes individual commands and success criteria. Both scripts preserve volumes; integration/browser gates fail honestly.

Account deletion automatically removes owned documents/Trash/workspaces after explicit warning and password/DELETE confirmation. A workspace containing documents owned by somebody else blocks the whole transaction. History in surviving others' documents retains an anonymized actor tombstone; downloaded/device copies and backups cannot be remotely erased. PDF supports bundled-font characters; unsupported scripts/glyphs fail clearly and can still be exported as TXT/Markdown. Inline rich text, alignment, collaborative undo/redo, typing indicators and ownership transfer remain deferred. These boundaries are not claims of complete production readiness.
