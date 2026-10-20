#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
for tool in docker node npm python3 curl; do
  command -v "$tool" >/dev/null || { echo "Missing required command: $tool" >&2; exit 2; }
done
docker info >/dev/null
export COMPOSE_PROJECT_NAME="coedit-verify-$(date +%s)"
mkdir -p .verification docs/screenshots
python3 scripts/init-env.py
compose=(docker compose -f compose.yaml -f compose.test.yaml)
preview_pid=''
cleanup() {
  if [[ -n "$preview_pid" ]]; then kill "$preview_pid" 2>/dev/null || true; fi
  "${compose[@]}" logs --no-color > .verification/compose.log 2>&1 || true
  "${compose[@]}" down --remove-orphans
}
trap cleanup EXIT
npm ci --prefix frontend
npm ci --prefix scripts
npm run format:check --prefix frontend
npm run lint --prefix frontend
npm test --prefix frontend
npm run test:render --prefix frontend
npm run build --prefix frontend
npm audit --prefix frontend --audit-level=high
npm audit --prefix scripts --audit-level=high
"${compose[@]}" --profile test run --rm tests gradle --no-daemon test bootJar spotlessCheck
"${compose[@]}" up --build -d --wait --wait-timeout 180
node scripts/acceptance.mjs
FAILURE_TESTS=1 node scripts/acceptance.mjs
NODE_A=http://localhost:8082 node scripts/auth-acceptance.mjs
node scripts/observability-check.mjs
node scripts/node_modules/playwright/cli.js install chromium
python3 -m http.server 5173 --bind 127.0.0.1 --directory frontend/dist > .verification/preview.log 2>&1 &
preview_pid=$!
for attempt in {1..30}; do
  if curl -fsS http://127.0.0.1:5173 >/dev/null; then break; fi
  sleep 1
done
node scripts/browser-audit.mjs
node scripts/auth-browser.mjs
node scripts/ux-browser.mjs
if ! command -v k6 >/dev/null; then
  echo 'k6 is required to finish the load gate; see BENCHMARKS.md.' >&2
  exit 2
fi
 : "${LOAD_EMAIL:?Set a verified load-test account email}"
: "${LOAD_PASSWORD:?Set its password}"
k6 run --summary-export .verification/k6-summary.json load-tests/collaboration.js
echo 'Automated local gates passed. Manual full-stack browser review remains separate.'
