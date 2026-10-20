import http from "k6/http";
import ws from "k6/ws";
import { check, sleep } from "k6";
import { Trend, Counter } from "k6/metrics";
const ackLatency = new Trend("operation_ack_ms", true),
  syncLatency = new Trend("sync_roundtrip_ms", true),
  propagation = new Trend("operation_propagation_ms", true),
  errors = new Counter("protocol_errors");
export const options = {
  vus: Number(__ENV.USERS || 10),
  duration: __ENV.DURATION || "60s",
  thresholds: {
    checks: ["rate>0.99"],
    operation_ack_ms: ["p(95)<2000"],
    protocol_errors: ["count==0"],
  },
};
const base = __ENV.BASE_URL || "http://localhost:8088",
  origin = __ENV.APP_ORIGIN || base;
export function setup() {
  if (!__ENV.LOAD_EMAIL || !__ENV.LOAD_PASSWORD)
    throw Error("Set LOAD_EMAIL and LOAD_PASSWORD for an explicitly registered, verified test account");
  const login = http.post(
    base + "/api/auth/login",
    JSON.stringify({
      email: __ENV.LOAD_EMAIL,
      password: __ENV.LOAD_PASSWORD,
    }),
    { headers: { "Content-Type": "application/json", Origin: origin } },
  );
  check(login, { "login succeeds": (r) => r.status === 200 });
  if (login.status !== 200) throw Error("Login failed");
  const cookie = login.cookies.coedit_session[0].value,
    headers = {
      Cookie: "coedit_session=" + cookie,
      Origin: origin,
      "Content-Type": "application/json",
    };
  const wsResponse = http.post(base + "/api/workspaces", JSON.stringify({name: "Load test " + Date.now()}), { headers });
  if (wsResponse.status !== 200) throw Error("Workspace provisioning failed");
  const workspace = wsResponse.json().id;
  const docs = [];
  for (let i = 0; i < Number(__ENV.DOCUMENTS || 1); i++) {
    const r = http.post(
      base + "/api/documents",
      JSON.stringify({
        workspaceId: workspace,
        title: "Load test " + Date.now() + " / " + i,
      }),
      { headers },
    );
    if (r.status !== 200) throw Error("Document provisioning failed");
    docs.push(r.json().id);
  }
  return { cookie, docs };
}
export default function (data) {
  const doc = data.docs[(__VU - 1) % data.docs.length],
    replica = `load_${__VU}_${__ITER}_${Date.now()}`,
    block = `1@${replica}`;
  let clock = 1,
    cursor = 0,
    joined = false,
    draining = false;
  const pending = {};
  let syncStart = 0;
  const result = ws.connect(
    base.replace(/^http/, "ws") + "/ws",
    { headers: { Cookie: "coedit_session=" + data.cookie, Origin: origin } },
    (socket) => {
      const send = (type, payload) =>
        socket.send(
          JSON.stringify({ version: 1, type, documentId: doc, payload }),
        );
      const sync = () => {
        if (syncStart) return;
        syncStart = Date.now();
        send("SYNC_REQUEST", { after: cursor });
      };
      socket.on("open", () => send("JOIN_DOCUMENT", { after: 0 }));
      socket.on("message", (raw) => {
        const m = JSON.parse(raw),
          p = m.payload;
        if (m.type === "SYNC_RESPONSE") {
          if (syncStart) syncLatency.add(Date.now() - syncStart);
          syncStart = 0;
          cursor = p.cursor;
          for (const item of p.operations) {
            const match = item.operation.id.match(
              /^\d+@load_\d+_\d+_(\d+)_sent_(\d+)$/,
            );
            if (match) propagation.add(Date.now() - Number(match[2]));
          }
          if (p.more) sync();
          else if (!joined && !draining) {
            joined = true;
            pending[block] = Date.now();
            send("CRDT_OPERATION", {
              operations: [
                { id: block, type: "B+", after: "0@root", value: "paragraph" },
              ],
            });
          }
        }
        if (m.type === "DIRTY") sync();
        if (m.type === "OPERATION_ACK")
          for (const id of p.acknowledged) {
            if (pending[id]) {
              ackLatency.add(Date.now() - pending[id]);
              delete pending[id];
            }
          }
        if (m.type === "ERROR") errors.add(1);
      });
      socket.setInterval(
        () => {
          if (!joined) return;
          const now = Date.now(),
            id = `${++clock}@${replica}_sent_${now}`;
          pending[id] = now;
          send("CRDT_OPERATION", {
            operations: [
              { id, type: "T+", block, after: "0@root", value: "x" },
            ],
          });
        },
        Number(__ENV.INTERVAL_MS || 250),
      );
      socket.setInterval(sync, 5000);
      socket.setTimeout(
        () => {
          joined = false;
          draining = true;
          socket.setTimeout(() => {
            check(pending, {
              "all operations acknowledged": (p) => Object.keys(p).length === 0,
            });
            socket.close();
          }, 5000);
        },
        Number(__ENV.SESSION_MS || 30000),
      );
    },
  );
  check(result, { "websocket connected": (r) => r && r.status === 101 });
  sleep(Math.random());
}
