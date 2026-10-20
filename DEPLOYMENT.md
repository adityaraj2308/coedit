# Local verification and deployment boundaries

`bash scripts/verify-local.sh` requires Docker/Compose, Node 24/npm, Python, curl, supported Chromium libraries and k6. It creates an isolated Compose project with fresh volumes, saves diagnostics under ignored `.verification/`, and removes only that project's containers/volumes on exit. Ports 8088, 8081, 8082, 8025, 9091, 3000 and 5173 must be available. Its Docker test service runs as root solely to access the host Docker socket; do not expose or deploy that test service.

The script runs formatting/type checks, all frontend tests, SSR smoke tests, both production builds, Testcontainers, real two-node HTTP/WebSocket acceptance, Redis interruption, node failure/reconnection, restart persistence, monitoring checks, the browser demo audit, and k6. It exits nonzero for missing prerequisites or failed checks. Install browser OS dependencies with `node scripts/node_modules/playwright/cli.js install --with-deps chromium` on a supported Linux machine. GitHub Actions performs that installation itself.

Expected success: all integration methods actually execute; no failed/skipped gates; replicas converge after concurrent/offline operations; a fresh replica recovers persisted content after database/backend restart; VIEWER/COMMENTER writes are rejected; snapshots/comments/mentions/shares behave as asserted; both Prometheus targets are up; browser checks pass; k6 reports actual measurements and meets configured thresholds.

The automated browser audit exercises the local demo, not authenticated server UI. Manual server review must cover login/register, workspace/document creation, independent sessions, cursors, comments/history/sharing, real network-offline refresh, roles, both themes, keyboard navigation, focus, zoom, responsive layouts and loading/empty/error states.

Production preparation is documented in [DEPLOYMENT_READY.md](DEPLOYMENT_READY.md), including mandatory verification migration, SMTP, TLS/WSS, private services and backup/restore. No deployment has been performed. Verification also runs Mailpit-backed account API acceptance and authenticated browser signup/reset flows; manual product review remains required.
