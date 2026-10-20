# Testing and verification

**On this page**

- [Latest supplied evidence](#latest-supplied-evidence)
- [Interpreting statuses](#interpreting-statuses)
- [What each layer checks](#what-each-layer-checks)
- [Reproducible project commands](#reproducible-project-commands)
- [Outstanding acceptance criteria](#outstanding-acceptance-criteria)
- [Documentation checks](#documentation-checks)


This guide distinguishes earlier recorded test results, the owner's local report and documentation checks. Reading implementation code is not executing an integration test.

## Latest supplied evidence

The archive's `THREE_UI_FIXES.md`, dated 20 October 2026, records these results. They were not rerun as an application verification campaign for this documentation-only task.

| Area | Recorded result | Boundary |
|---|---|---|
| Frontend tests | 30 passed, 0 failed, 0 skipped | Logic/utilities |
| React server-side render | 44 assertions passed | Markup, not browser interaction/layout |
| Java cached-dependency fallback | 25 main/test sources compiled; 20 unit tests passed | Not full Gradle/Boot JAR verification |
| TypeScript CRDT | 1,000 schedules passed | Tested randomized histories |
| Standalone Java CRDT | 1,000 schedules passed | Tested Java histories |
| Java/TypeScript parity | Passed | Shared fixture interpretation |
| Frontend production build | Passed | TypeScript/Vite build |
| Prettier check | Passed | Formatting |
| PDF alignment fixtures | Left/center/right coordinates passed; body unchanged | Fixture-specific export test |
| Acceptance script syntax | Passed | Parsing, not runtime scenarios |
| Database integration | 21 methods compiled, not executed | Docker was unavailable |
| Full backend production package | Not verified | Earlier dependency/cache limitation |
| Browser/full-stack gates | Not executed in report environment | Chromium executable/Docker unavailable |
| Load results | No measured results supplied | No latency/throughput claim |

PDF fixture title starts were 56, 214.249 and 372.499 points, with body start 56 in all three. Those are fixture measurements, not universal coordinates for every title. The initial missing PDF dependencies were restored with lockfile installation; final frontend build passed. A lazy PDF chunk-size warning remained.

The owner reports successful local Docker use. That is user-reported experience, not a substitute for independently observed per-scenario logs. No public deployment, real SMTP success or uptime guarantee is established.

## Interpreting statuses

Passed means a specific check completed successfully. Failed means a check/command did not succeed; distinguish an assertion failure from an unavailable dependency. Not executed means the test body never ran. Not verified means evidence does not establish the broader claim.

Do not count a compiled integration method as a passed test, SSR as a browser audit, or fallback compilation as a production JAR build.

## What each layer checks

| Layer | Example | What it does not establish |
|---|---|---|
| Unit | Duplicate inserts are idempotent | Real network/database behavior |
| Randomized | Replicas receive shuffled/duplicate operations and converge | All possible histories |
| Parity | Java and TypeScript interpret the same fixture | Transaction durability |
| Integration | Database access/metadata concurrency | Browser rendering |
| Browser | Login, controls and independent sessions | Production capacity |
| Failure acceptance | Node interruption/reconnect/restart | Every infrastructure failure |
| Load | Actual latency/errors under a stated workload | Unmeasured deployment guarantees |

## Reproducible project commands

Run from the application source root in a disposable test installation. Acceptance creates accounts/documents; failure tests disrupt services. Host ports must be free even if a separate Compose project name is used.

```sh
npm ci --prefix frontend
npm test --prefix frontend
npm run test:render --prefix frontend
npm run format:check --prefix frontend
npm run build --prefix frontend
```

Docker-capable Java/build gate:

```sh
docker compose -f compose.yaml -f compose.test.yaml --profile test run --rm tests gradle --no-daemon test bootJar spotlessCheck
```

Windows sequence:

```bat
scripts\verify-windows.cmd
```

Linux sequence:

```sh
bash scripts/verify-local.sh
```

Windows leaves manual multi-user review and k6 separate. Linux additionally requires k6 and a verified `LOAD_EMAIL`/`LOAD_PASSWORD` account in its test stack. Its separate project name does not avoid host-port collisions. Both require Docker and the appropriate host tools; Playwright needs Chromium and, on Linux, its system libraries.

Focused checks after installing scripts dependencies and starting the test stack:

```sh
npm ci --prefix scripts
node scripts/node_modules/playwright/cli.js install chromium
node scripts/acceptance.mjs
node scripts/auth-browser.mjs
node scripts/ux-browser.mjs
node scripts/observability-check.mjs
```

The supplied `sh scripts/audit-core.sh` performs the standalone CRDT audit with Java/compiler and frontend dependencies available. Do not copy environment-specific cache paths from older reports as portable setup instructions.

## Outstanding acceptance criteria

| Scenario | Success criterion |
|---|---|
| Concurrent sessions | Same content after pending work settles |
| Offline edits on both sides | Reconnect merges accepted operations without duplicate retries |
| Backend restart | Committed content/alignment retained |
| Cross-node clients | Shared edits reach both |
| Kill a node | Client reconnects and recovers durable state |
| Viewer/commenter writes | Server rejects content/alignment edits |
| Alignment/refresh/PDF | Saved title alignment retained, body unchanged |
| Desktop/mobile controls | Correct spacing, focus and Back/Close behavior |

## Documentation checks

This package checks required files, relative links/anchors, referenced images, SVG/PNG integrity and unchanged application source. The worked CRDT example is validated against the supplied TypeScript implementation. These are documentation checks, not additional full-stack pass counts.

No benchmarks or genuine browser screenshots are generated in an environment without the required runtime. Illustrations are explicitly labeled. See [sources and visual notes](15-SOURCES-AND-VISUAL-NOTES.md).

---

[Documentation home](README.md) · [Previous guide](10-DOCKER-AND-DEPLOYMENT.md) · [Next guide](12-TROUBLESHOOTING-AND-FAQ.md)
