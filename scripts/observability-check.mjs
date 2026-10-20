import assert from "node:assert/strict";
const prometheus = process.env.PROMETHEUS_URL || "http://localhost:9091";
async function verify() {
  const response = await fetch(prometheus + "/api/v1/targets");
  assert.equal(response.status, 200);
  const data = await response.json();
  const targets = data.data.activeTargets;
  assert.ok(targets.length >= 2);
  assert.ok(targets.every((t) => t.health === "up"));
  for (const metric of [
    "active_websocket_connections",
    "crdt_operations_persisted_total",
    "sync_requests_total",
  ]) {
    const body = await (
      await fetch(
        prometheus + "/api/v1/query?query=" + encodeURIComponent(metric),
      )
    ).json();
    assert.equal(body.status, "success");
    assert.ok(body.data.result.length > 0, metric + " missing");
  }
  const grafana = await fetch(
    (process.env.GRAFANA_URL || "http://localhost:3000") + "/api/health",
  );
  assert.equal(grafana.status, 200);
}
// Allow at most four Prometheus scrape intervals; fail honestly after the deadline.
for (let attempt = 0; ; attempt++) {
  try {
    await verify();
    break;
  } catch (e) {
    if (attempt === 19) throw e;
    await new Promise((r) => setTimeout(r, 2000));
  }
}
console.log(
  "PASS: both Prometheus targets, collaboration metrics and Grafana health",
);
