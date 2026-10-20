import test from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
import { Replica, ROOT } from "../src/crdt.ts";
import { exportPdf } from "../src/utils/pdfExport.ts";
const fonts = {
  regular: await readFile(
    new URL("../public/fonts/DejaVuSans.ttf", import.meta.url),
  ),
  bold: await readFile(
    new URL("../public/fonts/DejaVuSans-Bold.ttf", import.meta.url),
  ),
  mono: await readFile(
    new URL("../public/fonts/DejaVuSansMono.ttf", import.meta.url),
  ),
};
test("PDF exports selectable Unicode, all block types and multiple A4 pages without mutation", async () => {
  const r = new Replica("pdf-test");
  let after = ROOT;
  for (const kind of [
    "heading",
    "paragraph",
    "bullet",
    "number",
    "checklist",
    "quote",
    "code",
    "divider",
  ] as const) {
    const b = r.insertBlock(after, kind);
    after = b.id;
    r.edit(
      b.id,
      kind === "code"
        ? "const result = 42;\nreturn result;"
        : "Café — Ελληνικά — Привет: " + kind,
    );
  }
  for (let i = 0; i < 35; i++) {
    const b = r.insertBlock(after);
    after = b.id;
    r.edit(
      b.id,
      `Paragraph ${i + 1}. ` +
        "Readable exported text wraps with professional margins. ".repeat(8),
    );
  }
  const before = JSON.stringify(r.doc.snapshot());
  const bytes = await exportPdf(r.doc, "CoEdit export validation", fonts);
  assert.equal(JSON.stringify(r.doc.snapshot()), before);
  const pdf = await PDFDocument.load(bytes);
  assert.ok(pdf.getPageCount() > 2);
  assert.equal(pdf.getTitle(), "CoEdit export validation");
  assert.ok(Math.abs(pdf.getPages()[0].getWidth() - 595.28) < 1);
  await mkdir(new URL("../.verification/", import.meta.url), {
    recursive: true,
  });
  await writeFile(
    new URL("../.verification/export-validation.pdf", import.meta.url),
    bytes,
  );
});
test("PDF exports an empty document and reports unsupported glyphs without corrupting text", async () => {
  const r = new Replica("empty-pdf");
  assert.equal(
    (await PDFDocument.load(await exportPdf(r.doc, "", fonts))).getPageCount(),
    1,
  );
  const b = r.insertBlock(ROOT);
  r.edit(b.id, "漢字");
  await assert.rejects(
    exportPdf(r.doc, "Unsupported", fonts),
    /does not support/,
  );
});

test("PDF alignment fixtures preserve the body and generate all title positions", async () => {
  const r = new Replica("aligned-pdf");
  const b = r.insertBlock(ROOT);
  r.edit(b.id, "Body stays left aligned.");
  const before = JSON.stringify(r.doc.snapshot());
  for (const alignment of ["left", "center", "right"] as const) {
    const bytes = await exportPdf(r.doc, "Aligned title", fonts, alignment);
    assert.equal((await PDFDocument.load(bytes)).getPageCount(), 1);
    await mkdir(new URL("../.verification/", import.meta.url), {
      recursive: true,
    });
    await writeFile(
      new URL(`../.verification/title-${alignment}.pdf`, import.meta.url),
      bytes,
    );
  }
  assert.equal(JSON.stringify(r.doc.snapshot()), before);
});
