import { PDFDocument, PageSizes, rgb, type PDFFont } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import type { CRDTDocument } from "../crdt.ts";
import { numberInList } from "./editorTools.ts";

type FontBytes = { regular: Uint8Array; bold: Uint8Array; mono: Uint8Array };
async function loadFonts(): Promise<FontBytes> {
  const load = async (name: string) => {
    const response = await fetch(`/fonts/${name}.ttf`, {
      credentials: "same-origin",
    });
    if (!response.ok)
      throw Error("PDF fonts could not be loaded. Reconnect and try again.");
    return new Uint8Array(await response.arrayBuffer());
  };
  const [regular, bold, mono] = await Promise.all([
    load("DejaVuSans"),
    load("DejaVuSans-Bold"),
    load("DejaVuSansMono"),
  ]);
  return { regular, bold, mono };
}

/** Read-only snapshot: all text is captured before asynchronous font loading. */
export async function exportPdf(
  doc: CRDTDocument,
  title: string,
  bytes?: FontBytes,
  titleAlignment: "left" | "center" | "right" = "left",
) {
  const blocks = doc.sequence().map((b) => ({
    kind: doc.kind(b),
    text: doc.text(b.id),
    checked: doc.checked(b.id),
    number: numberInList(doc, b.id),
  }));
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(title || "Untitled document");
  pdf.setCreator("CoEdit");
  const source = bytes ?? (await loadFonts());
  const fonts = {
    regular: await pdf.embedFont(source.regular, { subset: true }),
    bold: await pdf.embedFont(source.bold, { subset: true }),
    mono: await pdf.embedFont(source.mono, { subset: true }),
  };
  const margin = 56,
    [width, height] = PageSizes.A4;
  let page = pdf.addPage(PageSizes.A4),
    y = height - margin;
  const next = () => {
    page = pdf.addPage(PageSizes.A4);
    y = height - margin;
  };
  function text(
    value: string,
    font: PDFFont,
    size: number,
    indent = 0,
    keepNext = false,
    quote = false,
    alignment: "left" | "center" | "right" = "left",
  ) {
    const clean = value
      .replace(/\t/g, "    ")
      .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "");
    const supported = new Set(font.getCharacterSet());
    for (const c of clean)
      if (c !== "\n" && !supported.has(c.codePointAt(0)!))
        throw Error(
          `PDF font does not support ${JSON.stringify(c)}. Use TXT or Markdown to preserve this text.`,
        );
    const max = width - 2 * margin - indent,
      lines: string[] = [];
    for (const paragraph of clean.split("\n")) {
      let line = "";
      for (const word of paragraph.split(/(\s+)/)) {
        if (font.widthOfTextAtSize(line + word, size) <= max) {
          line += word;
          continue;
        }
        if (line.trim()) {
          lines.push(line.trimEnd());
          line = "";
        }
        for (const char of word) {
          if (font.widthOfTextAtSize(line + char, size) > max) {
            lines.push(line);
            line = "";
          }
          line += char;
        }
      }
      lines.push(line.trimEnd());
    }
    const leading = size * 1.5,
      required = lines.length * leading + (keepNext ? 32 : 0);
    if (required <= height - 2 * margin && y - required < margin) next();
    for (const line of lines) {
      if (y - leading < margin) next();
      if (quote)
        page.drawLine({
          start: { x: margin + 2, y: y + 3 },
          end: { x: margin + 2, y: y - leading + 3 },
          thickness: 2,
          color: rgb(0.45, 0.45, 0.5),
        });
      page.drawText(line, {
        x:
          margin +
          indent +
          (alignment === "center"
            ? (max - font.widthOfTextAtSize(line, size)) / 2
            : alignment === "right"
              ? max - font.widthOfTextAtSize(line, size)
              : 0),
        y: y - size,
        size,
        font,
        color: rgb(0.12, 0.13, 0.17),
      });
      y -= leading;
    }
    y -= 10;
  }
  text(
    title || "Untitled document",
    fonts.bold,
    24,
    0,
    true,
    false,
    titleAlignment,
  );
  for (const block of blocks) {
    if (block.kind === "divider") {
      if (y < margin + 25) next();
      page.drawLine({
        start: { x: margin, y },
        end: { x: width - margin, y },
        thickness: 0.5,
        color: rgb(0.7, 0.7, 0.75),
      });
      y -= 22;
      continue;
    }
    const prefix =
      block.kind === "bullet"
        ? "• "
        : block.kind === "number"
          ? `${block.number}. `
          : block.kind === "checklist"
            ? `${block.checked ? "☑" : "☐"} `
            : "";
    text(
      prefix + block.text,
      block.kind === "heading"
        ? fonts.bold
        : block.kind === "code"
          ? fonts.mono
          : fonts.regular,
      block.kind === "heading" ? 16 : block.kind === "code" ? 10 : 11,
      block.kind === "quote" ? 16 : 0,
      block.kind === "heading",
      block.kind === "quote",
    );
  }
  pdf.getPages().forEach((p, i) =>
    p.drawText(`${i + 1} / ${pdf.getPageCount()}`, {
      x: margin,
      y: 28,
      size: 9,
      font: fonts.regular,
      color: rgb(0.45, 0.45, 0.5),
    }),
  );
  return pdf.save();
}
