import { writeFileSync } from "node:fs";
import { CRDTDocument, Replica, seedDocument } from "../frontend/src/crdt.ts";
const ops = seedDocument(),
  a = new Replica("Alice", new CRDTDocument().applyAll(ops)),
  b = new Replica("Bob", new CRDTDocument().applyAll(ops)),
  block = a.doc.sequence()[0].id;
const aa = a.edit(block, "Modern systems 🙂 bring people together."),
  bb = b.edit(block, b.doc.text(block) + " Every idea belongs.");
ops.push(...aa, ...bb);
a.doc.applyAll(bb);
const expected = a.doc
  .sequence()
  .map((e) => a.doc.text(e.id))
  .join("\n");
const lines = ops.map((o) =>
  [
    o.id,
    o.type,
    o.block ?? "",
    o.after ?? "",
    o.target ?? "",
    o.value == null ? "" : Buffer.from(o.value).toString("base64"),
  ].join("\t"),
);
writeFileSync(
  ".verification/parity.tsv",
  Buffer.from(expected).toString("base64") + "\n" + lines.join("\n") + "\n",
);
