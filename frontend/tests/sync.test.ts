import test from "node:test";
import assert from "node:assert/strict";
import { SyncClient } from "../src/sync.ts";
import { CRDTDocument, ROOT } from "../src/crdt.ts";
import type { LocalState } from "../src/storage.ts";
class Socket {
  static OPEN = 1;
  static instances: Socket[] = [];
  readyState = 1;
  sent: any[] = [];
  onopen?: () => void;
  onmessage?: (e: any) => void;
  onclose?: () => void;
  onerror?: () => void;
  constructor(url: string) {
    Socket.instances.push(this);
    queueMicrotask(() => this.onopen?.());
  }
  send(raw: string) {
    this.sent.push(JSON.parse(raw));
  }
  close() {
    this.readyState = 3;
    this.onclose?.();
  }
  receive(type: string, payload: any) {
    this.onmessage?.({
      data: JSON.stringify({ version: 1, type, documentId: "doc", payload }),
    });
  }
}
Object.assign(globalThis, {
  WebSocket: Socket,
  location: { protocol: "http:", host: "localhost" },
});
const tick = () => new Promise((r) => setTimeout(r, 5));
function fixture(saved?: LocalState) {
  let persisted = saved;
  const writes: any[] = [];
  const io = {
    read: async () => persisted,
    save: async (key: string, state: LocalState, ack: string[] = []) => {
      persisted = structuredClone(state);
      writes.push({ state, ack });
    },
  };
  const client = new SyncClient(
    "doc",
    "user",
    () => {},
    () => {},
    io,
  );
  return {
    client,
    writes,
    get saved() {
      return persisted;
    },
  };
}
function sync(socket: Socket, ops: any[] = [], cursor = 0, snapshot?: any) {
  socket.receive("SYNC_RESPONSE", {
    operations: ops,
    cursor,
    head: cursor,
    more: false,
    snapshot,
  });
}
test("pending edits persist before transmit and only leave the outbox on durable ACK", async () => {
  const f = fixture();
  try {
    await f.client.start();
    const socket = Socket.instances.at(-1)!;
    sync(socket);
    await tick();
    const b = f.client.replica.insertBlock();
    await f.client.submit([b]);
    assert.equal(f.writes.at(-1).state.pending[0].id, b.id);
    assert.equal(socket.sent.at(-1).type, "CRDT_OPERATION");
    assert.equal(f.client.pending.length, 1);
    socket.receive("OPERATION_ACK", { acknowledged: [b.id], head: 1 });
    await tick();
    assert.equal(f.client.pending.length, 0);
    assert.deepEqual(f.writes.at(-1).ack, [b.id]);
  } finally {
    f.client.stop();
  }
});
test("ACK never advances the contiguous sync cursor", async () => {
  const f = fixture();
  try {
    await f.client.start();
    const socket = Socket.instances.at(-1)!;
    sync(socket);
    await tick();
    socket.receive("OPERATION_ACK", { acknowledged: [], head: 99 });
    await tick();
    assert.equal(f.client.cursor, 0);
    assert.equal(socket.sent.at(-1).payload.after, 0);
  } finally {
    f.client.stop();
  }
});
test("refresh preserves pending IDs and snapshot catch-up preserves offline edits", async () => {
  const original = fixture();
  await original.client.start();
  original.client.setOffline(true);
  const b = original.client.replica.insertBlock();
  await original.client.submit([
    b,
    ...original.client.replica.edit(b.id, "offline"),
  ]);
  const saved = original.saved!;
  original.client.stop();
  const f = fixture(saved);
  try {
    await f.client.start();
    const socket = Socket.instances.at(-1)!;
    sync(socket, [], 0, new CRDTDocument().snapshot());
    await tick();
    assert.equal(f.client.replica.doc.text(b.id), "offline");
    assert.equal(f.client.pending[0].id, b.id);
    assert.notEqual(f.client.replica.client, original.client.replica.client);
    assert.ok(socket.sent.some((x) => x.type === "CRDT_OPERATION"));
  } finally {
    f.client.stop();
  }
});
test("stale sync responses cannot roll back the cursor", async () => {
  const f = fixture();
  try {
    await f.client.start();
    const socket = Socket.instances.at(-1)!;
    const b = { id: "1@other", type: "B+", after: ROOT, value: "paragraph" },
      x = { id: "2@other", type: "T+", block: b.id, after: ROOT, value: "x" };
    sync(
      socket,
      [
        { seq: 1, operation: b },
        { seq: 2, operation: x },
      ],
      2,
    );
    await tick();
    sync(socket, [{ seq: 1, operation: b }], 1);
    await tick();
    assert.equal(f.client.cursor, 2);
    assert.equal(f.client.replica.doc.text(b.id), "x");
  } finally {
    f.client.stop();
  }
});
test("snapshot catch-up never decreases a live replica clock", async () => {
  const f = fixture();
  try {
    await f.client.start();
    const socket = Socket.instances.at(-1)!;
    f.client.replica.doc.clock = 100;
    sync(socket, [], 0, new CRDTDocument().snapshot());
    await tick();
    assert.equal(f.client.replica.doc.clock, 100);
  } finally {
    f.client.stop();
  }
});
test("permission errors preserve pending edits and surface an attention state", async () => {
  const f = fixture();
  try {
    await f.client.start();
    const socket = Socket.instances.at(-1)!;
    sync(socket);
    await tick();
    const b = f.client.replica.insertBlock();
    await f.client.submit([b]);
    socket.receive("ERROR", { message: "Permission revoked" });
    await tick();
    assert.equal(f.client.pending.length, 1);
    assert.equal(f.client.status, "Needs attention");
    assert.equal(f.client.error, "Permission revoked");
  } finally {
    f.client.stop();
  }
});

test("shutdown before load never overwrites cached state", async () => {
  let release!: (value: undefined) => void;
  let writes = 0;
  const client = new SyncClient(
    "doc",
    "user",
    () => {},
    () => {},
    {
      read: () => new Promise((r) => (release = r)),
      save: async () => {
        writes++;
      },
    },
  );
  const start = client.start();
  client.stop();
  release(undefined);
  await start;
  assert.equal(writes, 0);
});
test("rejected operations remain blocked after sync and subsequent edits", async () => {
  const f = fixture();
  try {
    await f.client.start();
    const socket = Socket.instances.at(-1)!;
    sync(socket);
    await tick();
    await f.client.submit([f.client.replica.insertBlock()]);
    socket.receive("ERROR", { message: "Permission revoked" });
    await tick();
    const sent = socket.sent.filter((m) => m.type === "CRDT_OPERATION").length;
    sync(socket);
    await tick();
    await f.client.submit([f.client.replica.insertBlock()]);
    assert.equal(f.client.status, "Needs attention");
    assert.equal(f.client.pending.length, 2);
    assert.equal(
      socket.sent.filter((m) => m.type === "CRDT_OPERATION").length,
      sent,
    );
  } finally {
    f.client.stop();
  }
});
test("queued writes commit before the combined batch is transmitted", async () => {
  const releases: (() => void)[] = [];
  const client = new SyncClient(
    "doc",
    "user",
    () => {},
    () => {},
    {
      read: async () => undefined,
      save: () => new Promise<void>((r) => releases.push(r)),
    },
  );
  try {
    await client.start();
    const socket = Socket.instances.at(-1)!;
    const a = client.submit([client.replica.insertBlock()]);
    await tick();
    const b = client.submit([client.replica.insertBlock()]);
    await tick();
    releases.shift()!();
    await tick();
    assert.equal(
      socket.sent.filter((m) => m.type === "CRDT_OPERATION").length,
      0,
    );
    releases.shift()!();
    await Promise.all([a, b]);
    assert.equal(socket.sent.at(-1).payload.operations.length, 2);
  } finally {
    client.stop();
  }
});
