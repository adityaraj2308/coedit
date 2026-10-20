import test from "node:test";
import assert from "node:assert/strict";
import { Replica, ROOT, CRDTDocument } from "../src/crdt.ts";
import {
  anchorAt,
  anchorOffset,
  formatBlock,
  peerColor,
  exportDocument,
  safeFilename,
  numberInList,
} from "../src/utils/editorTools.ts";
function fixture() {
  const a = new Replica("alice");
  const block = a.insertBlock(ROOT);
  const initial = [block, ...a.edit(block.id, "A🙂BC")];
  const b = new Replica("bob");
  b.doc.applyAll(initial);
  return { a, b, id: block.id };
}
test("cursor anchors use UTF-16 positions and reject unknown remote anchors", () => {
  const { a, id } = fixture();
  assert.equal(anchorOffset(a.doc, id, anchorAt(a.doc, id, 3)), 3);
  assert.equal(anchorAt(a.doc, id, 2), anchorAt(a.doc, id, 1));
  assert.equal(anchorOffset(a.doc, id, "999@missing"), null);
  assert.equal(anchorOffset(a.doc, id, ROOT), 0);
});
test("selection anchors converge after concurrent insertion/deletion and duplicate out-of-order reconnect", () => {
  for (let n = 0; n < 100; n++) {
    const { a, b, id } = fixture();
    const left = anchorAt(a.doc, id, 3),
      right = anchorAt(a.doc, id, 4);
    const first = a.edit(id, "A🙂C"),
      second = b.edit(id, "ZA🙂BC");
    a.doc.applyAll([...second].reverse()).applyAll(second);
    b.doc.applyAll([...first].reverse()).applyAll(first);
    assert.equal(a.doc.text(id), b.doc.text(id));
    assert.equal(anchorOffset(a.doc, id, left), anchorOffset(b.doc, id, left));
    assert.equal(
      anchorOffset(a.doc, id, right),
      anchorOffset(b.doc, id, right),
    );
    const restored = new CRDTDocument(a.doc.snapshot());
    assert.equal(
      anchorOffset(restored, id, right),
      anchorOffset(a.doc, id, right),
    );
  }
});
test("anchors from a different document are hidden", () => {
  const { a, id } = fixture();
  const foreign = new Replica("foreign"),
    block = foreign.insertBlock(ROOT);
  foreign.edit(block.id, "other");
  assert.equal(
    anchorOffset(a.doc, id, foreign.doc.sequence(block.id)[0].id),
    null,
  );
});
test("toolbar formatting uses existing KIND operations and converges with concurrent text", () => {
  const { a, b, id } = fixture();
  const format = formatBlock(a, id, "heading"),
    text = b.edit(id, "Collaborative text");
  a.doc.applyAll(text);
  b.doc.applyAll(format);
  assert.equal(a.doc.kind(a.doc.sequence()[0]), "heading");
  assert.equal(a.doc.text(id), b.doc.text(id));
  assert.deepEqual(formatBlock(a, "999@missing", "paragraph"), []);
  assert.equal(
    a.doc.kind(a.doc.sequence()[0]),
    b.doc.kind(b.doc.sequence()[0]),
  );
  const clear = formatBlock(a, id, "paragraph");
  b.doc.applyAll(clear);
  assert.equal(b.doc.kind(b.doc.sequence()[0]), "paragraph");
});
test("exports preserve block formats, escape markdown and never mutate state", () => {
  const { a, id } = fixture();
  formatBlock(a, id, "heading");
  const code = a.insertBlock(id, "code");
  a.edit(code.id, "```unsafe\n<script>");
  const check = a.insertBlock(code.id, "checklist");
  a.edit(check.id, "task");
  a.emit({ type: "CHECK", block: check.id, value: "true" });
  const before = JSON.stringify(a.doc.snapshot());
  const md = exportDocument(a.doc, "My *title*", true),
    txt = exportDocument(a.doc, "My title", false);
  assert.ok(md.includes("# My \\*title\\*"));
  assert.ok(md.includes("## A🙂BC"));
  assert.ok(md.includes("````\n```unsafe\n<script>\n````"));
  assert.ok(md.includes("- [x] task"));
  assert.ok(txt.includes("[x] task"));
  assert.equal(JSON.stringify(a.doc.snapshot()), before);
});
test("export filenames are safe on Windows and colors are deterministic", () => {
  assert.equal(safeFilename("CON"), "CoEdit-document");
  assert.equal(safeFilename("../hello:<x>?"), ".._hello__x__");
  assert.equal(safeFilename(""), "CoEdit-document");
  assert.equal(peerColor("alice"), peerColor("alice"));
  assert.match(peerColor("alice"), /^#[0-9a-f]{6}$/);
});

test("numbered lists restart after non-list blocks", () => {
  const r = new Replica("lists");
  const a = r.insertBlock(ROOT, "number"),
    b = r.insertBlock(a.id, "number"),
    c = r.insertBlock(b.id, "paragraph"),
    d = r.insertBlock(c.id, "number");
  assert.equal(numberInList(r.doc, a.id), 1);
  assert.equal(numberInList(r.doc, b.id), 2);
  assert.equal(numberInList(r.doc, c.id), 0);
  assert.equal(numberInList(r.doc, d.id), 1);
});
