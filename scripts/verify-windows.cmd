@echo off
setlocal
cd /d "%~dp0.."
rem Requires Docker Desktop Linux containers, Python, Node 24 and Java 21.
docker info >nul 2>&1 || exit /b 1
python scripts\init-env.py || exit /b 1
docker compose -f compose.yaml -f compose.test.yaml config --quiet || exit /b 1
call npm ci --prefix frontend || exit /b 1
call npm ci --prefix scripts || exit /b 1
call npm test --prefix frontend || exit /b 1
call npm run test:render --prefix frontend || exit /b 1
call npm run format:check --prefix frontend || exit /b 1
call npm run build --prefix frontend || exit /b 1
docker compose -f compose.yaml -f compose.test.yaml --profile test run --rm tests gradle --no-daemon test bootJar spotlessCheck || exit /b 1
docker compose -f compose.yaml -f compose.test.yaml up --build -d --wait --wait-timeout 180 || exit /b 1
node scripts\acceptance.mjs || exit /b 1
set FAILURE_TESTS=1
node scripts\acceptance.mjs || exit /b 1
set FAILURE_TESTS=
set NODE_A=http://localhost:8082
node scripts\auth-acceptance.mjs || exit /b 1
set NODE_A=
node scripts\node_modules\playwright\cli.js install chromium || exit /b 1
node scripts\auth-browser.mjs || exit /b 1
node scripts\ux-browser.mjs || exit /b 1
node scripts\observability-check.mjs || exit /b 1
echo Automated Windows gates passed. Existing Docker volumes were preserved.
echo Manual multi-user browser review and k6 load tests remain separate gates.
endlocal
