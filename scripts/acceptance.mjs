/** Real HTTP + WebSocket acceptance against two independent backend nodes. */
import { mailToken } from "./mailpit.mjs";
import assert from "node:assert/strict";
import { WebSocket } from "ws";
import { execFileSync } from "node:child_process";
import { CRDTDocument, Replica, ROOT } from "../frontend/src/crdt.ts";
const A = process.env.NODE_A || "http://localhost:8081",
  B = process.env.NODE_B || "http://localhost:8082",
  origin = process.env.APP_ORIGIN || "http://localhost:8088";
let checks = [];
function pass(name) {
  checks.push(name);
  console.log("PASS", name);
}
async function request(base, path, method = "GET", body, cookie, retry = 0) {
  const res = await fetch(base + "/api" + path, {
    method,
    headers: {
      Origin: origin,
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 429 && retry < 2) {
    await res.arrayBuffer();
    await new Promise((r) =>
      setTimeout(
        r,
        Math.min(60, Number(res.headers.get("retry-after") || 60)) * 1000,
      ),
    );
    return request(base, path, method, body, cookie, retry + 1);
  }
  const raw = await res.text();
  return {
    status: res.status,
    body: raw ? JSON.parse(raw) : null,
    cookie: res.headers.get("set-cookie")?.split(";")[0],
  };
}
const suffix = crypto.randomUUID();
const password = crypto.randomUUID() + "!";
async function register(name, base = A) {
  const res = await request(base, "/auth/register", "POST", {
    name,
    email: name + suffix + "@example.test",
    password,
  });
  assert.equal(res.status, 200);
  assert.equal(res.cookie, undefined, "Registration must not grant a session");
  const email = name + suffix + "@example.test";
  assert.equal(
    (await request(base, "/auth/login", "POST", { email, password })).status,
    403,
  );
  const token = await mailToken(email, "verify");
  assert.equal(
    (await request(base, "/auth/verify-email", "POST", { token })).status,
    200,
  );
  const login = await request(base, "/auth/login", "POST", { email, password });
  assert.equal(login.status, 200);
  assert.ok(login.cookie);
  return { cookie: login.cookie, id: login.body.id, email };
}
const alice = await register("Alice"),
  bob = await register("Bob", B),
  viewer = await register("Viewer"),
  commenter = await register("Commenter"),
  stranger = await register("Stranger");
pass("registration isolation, email verification and authenticated cookies");
const workspace = (
  await request(
    A,
    "/workspaces",
    "POST",
    { name: "Acceptance " + suffix },
    alice.cookie,
  )
).body.id;
for (const [person, role] of [
  [bob, "EDITOR"],
  [viewer, "VIEWER"],
  [commenter, "COMMENTER"],
]) {
  const invite = await request(
    A,
    `/workspaces/${workspace}/invitations`,
    "POST",
    { email: person.email, role },
    alice.cookie,
  );
  assert.equal(invite.status, 200);
  assert.equal(
    (
      await request(
        B,
        "/invitations/" + invite.body.token + "/accept",
        "POST",
        undefined,
        person.cookie,
      )
    ).status,
    200,
  );
}
pass("workspace invitation email binding and roles");
const doc = (
  await request(
    A,
    "/documents",
    "POST",
    { workspaceId: workspace, title: "Acceptance document" },
    alice.cookie,
  )
).body.id;
const alignmentWrites = await Promise.all([
  request(A, `/documents/${doc}/title-alignment`, "PUT", {alignment: "center"}, alice.cookie),
  request(B, `/documents/${doc}/title-alignment`, "PUT", {alignment: "right"}, bob.cookie),
]);
for (const result of alignmentWrites) assert.equal(result.status, 200);
const finalAlignment = alignmentWrites.map(r => r.body).sort((a,b) => b.title_alignment_version - a.title_alignment_version)[0];
for (const person of [alice, bob, viewer]) {
  const read = await request(B, `/documents/${doc}`, "GET", undefined, person.cookie);
  assert.equal(read.body.title_alignment, finalAlignment.title_alignment);
  assert.equal(read.body.title_alignment_version, finalAlignment.title_alignment_version);
}
for (const person of [viewer, commenter]) assert.equal((await request(B, `/documents/${doc}/title-alignment`, "PUT", {alignment: "left"}, person.cookie)).status, 403);
assert.equal((await request(A, `/documents/${doc}/title-alignment`, "PUT", {alignment: "invalid"}, alice.cookie)).status, 400);
pass("concurrent cross-node title alignment converges; viewer/commenter and invalid values rejected");
class Peer {
  constructor(base, account) {
    this.base = base;
    this.account = account;
    this.replica = new Replica(crypto.randomUUID());
    this.cursor = 0;
    this.pending = [];
    this.errors = [];
    this.events = [];
  }
  send(type, payload) {
    this.ws.send(
      JSON.stringify({ version: 1, type, documentId: doc, payload }),
    );
  }
  async connect() {
    const firstEvent = this.events.length;
    this.ws = new WebSocket(this.base.replace("http", "ws") + "/ws", {
      headers: { Cookie: this.account.cookie, Origin: origin },
    });
    await new Promise((resolve, reject) => {
      this.ws.once("open", resolve);
      this.ws.once("error", reject);
    });
    this.ws.on("message", (raw) => {
      const m = JSON.parse(raw.toString()),
        p = m.payload;
      this.events.push(m);
      if (m.type === "SYNC_RESPONSE") {
        if (p.cursor < this.cursor) return;
        if (p.snapshot) {
          const clock = this.replica.doc.clock;
          this.replica.doc = new CRDTDocument(p.snapshot);
          this.replica.doc.clock = Math.max(clock, this.replica.doc.clock);
          this.replica.doc.applyAll(this.pending);
        }
        this.replica.doc.applyAll(p.operations.map((o) => o.operation));
        this.cursor = p.cursor;
        if (p.more) this.sync();
      }
      if (m.type === "DIRTY") this.sync();
      if (m.type === "OPERATION_ACK")
        this.pending = this.pending.filter(
          (o) => !p.acknowledged.includes(o.id),
        );
      if (m.type === "ERROR") this.errors.push(p);
    });
    this.send("JOIN_DOCUMENT", { after: this.cursor });
    this.timer = setInterval(
      () => this.ws.readyState === WebSocket.OPEN && this.sync(),
      500,
    );
    await until(() =>
      this.events
        .slice(firstEvent)
        .some((e) => e.type === "SYNC_RESPONSE" && !e.payload.more),
    );
  }
  sync() {
    this.send("SYNC_REQUEST", { after: this.cursor });
  }
  submit(ops) {
    this.pending.push(...ops);
    this.send("CRDT_OPERATION", { operations: ops });
  }
  disconnect() {
    clearInterval(this.timer);
    this.ws.close();
  }
}
async function until(condition, timeout = 15000) {
  const end = Date.now() + timeout;
  while (!condition()) {
    if (Date.now() > end)
      throw Error("Timed out waiting for acceptance condition");
    await new Promise((r) => setTimeout(r, 50));
  }
}
const pa = new Peer(A, alice),
  pb = new Peer(B, bob);
await pa.connect();
await pb.connect();
const block = pa.replica.insertBlock();
pa.submit([
  block,
  ...pa.replica.edit(block.id, "Distributed systems are useful."),
]);
await until(
  () => pb.replica.doc.text(block.id) === "Distributed systems are useful.",
);
pass("WebSocket edits cross node A to B");
const aa = pa.replica.edit(block.id, "Modern distributed systems are useful."),
  bb = pb.replica.edit(block.id, "Distributed systems are very useful.");
pa.submit(aa);
pb.submit(bb);
await until(
  () =>
    pa.replica.doc.text(block.id) === pb.replica.doc.text(block.id) &&
    pa.pending.length === 0 &&
    pb.pending.length === 0,
);
assert.equal(
  pa.replica.doc.text(block.id),
  "Modern distributed systems are very useful.",
);
pass("critical compatible concurrent merge");
const repeated = await request(
  A,
  `/documents/${doc}/operations`,
  "POST",
  aa,
  alice.cookie,
);
assert.equal(repeated.status, 200);
pass("durable idempotent retry");
for (const person of [viewer, commenter, stranger]) {
  const r = await request(
    B,
    `/documents/${doc}/operations`,
    "POST",
    [
      {
        id: "999@denied",
        type: "T+",
        block: block.id,
        after: ROOT,
        value: "!",
      },
    ],
    person.cookie,
  );
  assert.ok([403, 404].includes(r.status));
}
pass("viewer, commenter and outsider cannot edit");
const comment = await request(
  A,
  `/documents/${doc}/comments`,
  "POST",
  {
    body: "@" + bob.email + " please review",
    blockId: block.id,
    mentions: [bob.id],
  },
  commenter.cookie,
);
assert.equal(comment.status, 200);
assert.equal(
  (
    await request(
      A,
      `/documents/${doc}/comments`,
      "POST",
      { body: "denied" },
      viewer.cookie,
    )
  ).status,
  403,
);
assert.equal(
  (await request(B, "/notifications", "GET", undefined, bob.cookie)).body
    .length,
  1,
);
pass("comments, mentions and viewer restriction");
const snapshot = (
  await request(
    A,
    `/documents/${doc}/versions`,
    "POST",
    { summary: "Acceptance checkpoint" },
    alice.cookie,
  )
).body.id;
assert.ok(
  (
    await request(
      B,
      `/documents/${doc}/versions/${snapshot}`,
      "GET",
      undefined,
      bob.cookie,
    )
  ).body.elements.length,
);
pass("durable snapshot and history");
pa.disconnect();
const offline = pa.replica.edit(
  block.id,
  "Offline " + pa.replica.doc.text(block.id),
);
pb.submit(
  pb.replica.edit(block.id, pb.replica.doc.text(block.id) + " Together."),
);
await until(() => pb.pending.length === 0);
pa.pending.push(...offline);
await pa.connect();
pa.send("CRDT_OPERATION", { operations: offline });
await until(
  () =>
    pa.replica.doc.text(block.id) === pb.replica.doc.text(block.id) &&
    pa.pending.length === 0,
);
assert.ok(pa.replica.doc.text(block.id).includes("Offline"));
assert.ok(pa.replica.doc.text(block.id).includes("Together."));
pass("disconnect, offline operations, reconnect convergence");
const share = (
  await request(A, `/documents/${doc}/shares`, "POST", undefined, alice.cookie)
).body.token;
assert.equal((await request(B, "/public/" + share)).status, 200);
await request(A, `/documents/${doc}/shares`, "DELETE", undefined, alice.cookie);
assert.equal((await request(B, "/public/" + share)).status, 404);
pass("read-only public share and revocation");
pa.send("NONSENSE", {});
await until(() => pa.errors.length > 0);
pass("malformed/unknown message rejected without crashing node");
if (process.env.FAILURE_TESTS === "1") {
  const compose = (...args) =>
    execFileSync(
      "docker",
      ["compose", "-f", "compose.yaml", "-f", "compose.test.yaml", ...args],
      { stdio: "inherit" },
    );
  try {
    compose("stop", "redis");
    pb.submit(
      pb.replica.edit(block.id, pb.replica.doc.text(block.id) + " Redis-down."),
    );
    await until(
      () => pa.replica.doc.text(block.id).includes("Redis-down."),
      20000,
    );
    pass("missed Redis notifications repaired by durable synchronization");
  } finally {
    compose("start", "redis");
  }
  const before = pb.replica.doc.text(block.id);
  compose("kill", "backend-a");
  pa.disconnect();
  pa.base = B;
  await pa.connect();
  pa.submit(pa.replica.edit(block.id, before + " Failover."));
  await until(() => pb.replica.doc.text(block.id).endsWith("Failover."));
  pass("node crash, cross-node reconnection and continued editing");
  compose("start", "backend-a");
  pa.disconnect();
  pb.disconnect();
  compose("restart", "postgres");
  compose("restart", "backend-a", "backend-b");
  compose("up", "-d", "--wait", "--wait-timeout", "180");
  let recovered = false;
  for (let i = 0; i < 30; i++) {
    try {
      const r = await request(
        B,
        `/documents/${doc}/sync`,
        "GET",
        undefined,
        bob.cookie,
      );
      if (r.status === 200) {
        recovered = true;
        break;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 1000));
  }
  assert.ok(recovered);
  pb.replica = new Replica(crypto.randomUUID());
  pb.cursor = 0;
  pb.pending = [];
  await pb.connect();
  assert.ok(pb.replica.doc.text(block.id).endsWith("Failover."));
  assert.equal((await request(B, `/documents/${doc}`, "GET", undefined, alice.cookie)).body.title_alignment, finalAlignment.title_alignment);
  pass("database restart retains operations and title alignment");
}
await request(
  B,
  `/documents/${doc}/versions/${snapshot}/restore`,
  "POST",
  undefined,
  alice.cookie,
);
const final = await request(
  B,
  `/documents/${doc}/sync`,
  "GET",
  undefined,
  alice.cookie,
);
assert.equal(final.status, 200);
pass("authorized version restore");
const previousErrors = pb.errors.length;
assert.equal(
  (
    await request(
      B,
      `/documents/${doc}/permissions`,
      "PUT",
      { userId: bob.id, role: "VIEWER" },
      alice.cookie,
    )
  ).status,
  200,
);
pb.send("CRDT_OPERATION", {
  operations: [
    {
      id: `1@denied-${crypto.randomUUID()}`,
      type: "B+",
      after: ROOT,
      value: "paragraph",
    },
  ],
});
await until(() => pb.errors.length > previousErrors);
pass("connected editor downgraded to viewer cannot write");
assert.equal(
  (
    await request(
      B,
      `/workspaces/${workspace}/members/${bob.id}`,
      "DELETE",
      undefined,
      alice.cookie,
    )
  ).status,
  200,
);
assert.equal(
  (await request(B, `/documents/${doc}`, "GET", undefined, bob.cookie)).status,
  404,
);
const removedErrors = pb.errors.length;
pb.send("SYNC_REQUEST", { after: pb.cursor });
await until(
  () =>
    pb.errors.length > removedErrors || pb.ws.readyState === WebSocket.CLOSED,
);
pass("removed member loses explicit and workspace access while connected");
const trashReader = new Peer(B, viewer);
await trashReader.connect();
const contentBeforeTrash = trashReader.replica.doc
  .sequence()
  .map((b) => trashReader.replica.doc.text(b.id))
  .join("\n");
assert.equal(
  (await request(B, `/documents/${doc}`, "DELETE", undefined, alice.cookie))
    .status,
  200,
);
await until(() => trashReader.ws.readyState === WebSocket.CLOSED, 25000);
assert.equal(
  (await request(B, `/documents/${doc}/sync`, "GET", undefined, viewer.cookie))
    .status,
  404,
);
assert.equal(
  (await request(B, `/trash/${doc}/restore`, "POST", undefined, viewer.cookie))
    .status,
  404,
);
assert.equal(
  (await request(B, `/trash/${doc}/restore`, "POST", undefined, alice.cookie))
    .status,
  200,
);
trashReader.disconnect();
await trashReader.connect();
assert.equal(
  trashReader.replica.doc
    .sequence()
    .map((b) => trashReader.replica.doc.text(b.id))
    .join("\n"),
  contentBeforeTrash,
);
pass(
  "Trash closes active read sessions; owner restore preserves converged content",
);
assert.equal(
  (
    await request(
      B,
      "/account",
      "DELETE",
      { password, confirmation: "DELETE" },
      viewer.cookie,
    )
  ).status,
  200,
);
assert.equal(
  (await request(B, "/workspaces", "GET", undefined, viewer.cookie)).status,
  401,
);
await until(() => trashReader.ws.readyState === WebSocket.CLOSED, 25000);
trashReader.disconnect();
pass("account deletion revokes existing JWT and connected WebSocket access");
// Deleting the owner cleans live owned resources; a different-node collaborator loses access.
const finalReader = new Peer(B, commenter);
await finalReader.connect();
assert.equal((await request(B, "/account", "DELETE", {password, confirmation: "DELETE"}, alice.cookie)).status, 200);
await until(() => finalReader.ws.readyState === WebSocket.CLOSED, 25000);
assert.equal((await request(B, `/documents/${doc}`, "GET", undefined, commenter.cookie)).status, 404);
assert.equal((await request(B, `/documents/${doc}/sync`, "GET", undefined, commenter.cookie)).status, 404);
assert.equal((await request(B, "/workspaces", "GET", undefined, alice.cookie)).status, 401);
finalReader.disconnect();
pass("owner deletion removes live owned resources and closes cross-node collaborator sessions");
pa.disconnect();
pb.disconnect();
console.log(
  JSON.stringify({ checks, date: new Date().toISOString() }, null, 2),
);
