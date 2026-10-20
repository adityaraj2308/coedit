import test from "node:test";
import assert from "node:assert/strict";
import {
  CRDTDocument,
  Replica,
  ROOT,
  seedDocument,
  validate,
} from "../src/crdt.ts";
import type { Op } from "../src/crdt.ts";
function rng(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
function shuffle<T>(a: T[], random: () => number) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}
function base() {
  const r = new Replica("seed"),
    b = r.insertBlock();
  const ops = [b, ...r.edit(b.id, "Distributed systems are useful.")];
  return { ops, block: b.id };
}
test("compatible concurrent edits preserve both contributions", () => {
  const { ops, block } = base();
  const a = new Replica("A", new CRDTDocument().applyAll(ops)),
    b = new Replica("B", new CRDTDocument().applyAll(ops));
  const aa = a.edit(block, "Modern distributed systems are useful."),
    bb = b.edit(block, "Distributed systems are very useful.");
  a.doc.applyAll(bb);
  b.doc.applyAll(aa);
  assert.equal(
    a.doc.text(block),
    "Modern distributed systems are very useful.",
  );
  assert.deepEqual(a.doc.snapshot(), b.doc.snapshot());
});
test("1,000 seeded four-replica schedules: delays, duplicates, offline batches, snapshots", () => {
  for (let trial = 1; trial <= 1000; trial++) {
    const random = rng(trial),
      { ops, block } = base();
    const clients = ["A", "B", "C", "D"].map(
      (id) => new Replica(id, new CRDTDocument().applyAll(ops)),
    );
    const log = [...ops];
    for (let step = 0; step < 60; step++) {
      const c = clients[Math.floor(random() * 4)];
      if (random() < 0.35)
        c.doc.applyAll(
          shuffle(log, random).slice(0, Math.floor(random() * log.length)),
        );
      const text = [...c.doc.text(block)],
        pos = Math.floor(random() * (text.length + 1));
      if (random() < 0.45 && text.length)
        text.splice(Math.min(pos, text.length - 1), 1);
      else
        text.splice(pos, 0, ["x", "🙂", "中", "\n"][Math.floor(random() * 4)]);
      log.push(...c.edit(block, text.join("")));
    }
    const results = clients.map((c) => {
      c.doc = new CRDTDocument(c.doc.snapshot());
      c.doc.applyAll(shuffle([...log, ...log], random));
      return c.doc.snapshot();
    });
    results.forEach((s) => assert.deepEqual(s, results[0], `seed ${trial}`));
  }
});
test("delete before insert, missing predecessor, duplicate insertion", () => {
  const r = new Replica("a"),
    b = r.insertBlock(),
    x = r.emit({ type: "T+", block: b.id, after: ROOT, value: "a" }),
    y = r.emit({ type: "T+", block: b.id, after: x.id, value: "b" }),
    d = r.emit({ type: "T-", block: b.id, target: x.id });
  const doc = new CRDTDocument().applyAll([d, y, y, b, x]);
  assert.equal(doc.text(b.id), "b");
});
test("concurrent blocks and kind registers converge", () => {
  const a = new Replica("A"),
    b = new Replica("B"),
    aa = a.insertBlock(),
    bb = b.insertBlock();
  const ops = [
    aa,
    bb,
    a.emit({ type: "KIND", block: aa.id, value: "code" }),
    b.emit({ type: "KIND", block: aa.id, value: "quote" }),
  ];
  const x = new CRDTDocument().applyAll(ops),
    y = new CRDTDocument().applyAll([...ops].reverse());
  assert.equal(x.kind(x.elements.get(aa.id)!), "quote");
  assert.deepEqual(x.snapshot(), y.snapshot());
});
test("reject cycles, malformed identifiers, multiple characters and collisions", () => {
  for (const op of [
    { id: "1@a", type: "B+", after: "1@a", value: "paragraph" },
    { id: "2@a", type: "T+", block: "1@a", after: ROOT, value: "ab" },
    { id: "NaN@a", type: "B+", after: ROOT, value: "paragraph" },
  ])
    assert.throws(() => validate(op as Op));
  const doc = new CRDTDocument().applyAll([
    { id: "1@a", type: "B+", after: ROOT, value: "paragraph" },
  ]);
  assert.throws(() =>
    doc.apply({ id: "1@a", type: "B+", after: ROOT, value: "code" }),
  );
});
test("snapshot materializes state without replay and retains tombstones", () => {
  const { ops, block } = base(),
    r = new Replica("z", new CRDTDocument().applyAll(ops));
  r.edit(block, "Offline 🙂");
  const snap = r.doc.snapshot(),
    rebuilt = new CRDTDocument(snap);
  assert.deepEqual(rebuilt.snapshot(), snap);
  rebuilt.applyAll(ops);
  assert.equal(rebuilt.text(block), "Offline 🙂");
});
test("seed fixture stays deterministic", () => {
  const ops = seedDocument(),
    a = new CRDTDocument().applyAll(ops),
    b = new CRDTDocument().applyAll([...ops].reverse());
  assert.deepEqual(a.snapshot(), b.snapshot());
  assert.equal(a.sequence().length, 10);
});
