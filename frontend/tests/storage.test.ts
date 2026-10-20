import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import { readLocal, saveLocal } from "../src/storage.ts";
import { Replica } from "../src/crdt.ts";
test("IndexedDB retains concurrent tab outboxes and ignores stale snapshots", async () => {
  const key = "storage:" + crypto.randomUUID();
  const a = new Replica("a"),
    b = new Replica("b");
  const first = a.insertBlock(),
    second = b.insertBlock();
  await saveLocal(key, {
    snapshot: a.doc.snapshot(),
    pending: [first],
    cursor: 10,
  });
  await saveLocal(key, {
    snapshot: b.doc.snapshot(),
    pending: [second],
    cursor: 2,
  });
  let saved = (await readLocal(key))!;
  assert.equal(saved.cursor, 10);
  assert.equal(saved.pending.length, 2);
  await saveLocal(
    key,
    { snapshot: a.doc.snapshot(), pending: [], cursor: 11 },
    [first.id],
  );
  saved = (await readLocal(key))!;
  assert.deepEqual(
    saved.pending.map((o) => o.id),
    [second.id],
  );
  assert.equal(saved.cursor, 11);
});
