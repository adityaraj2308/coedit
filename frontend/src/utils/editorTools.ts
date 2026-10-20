import {
  ROOT,
  type CRDTDocument,
  type Kind,
  type Op,
  type Replica,
} from "../crdt.ts";

/** UTF-16 offsets match textarea selectionStart/End; anchors remain CRDT IDs. */
export function anchorAt(doc: CRDTDocument, block: string, offset: number) {
  let length = 0,
    id = ROOT;
  for (const e of doc.sequence(block)) {
    length += e.value.length;
    if (length > offset) break;
    id = e.id;
  }
  return id;
}
export function anchorOffset(
  doc: CRDTDocument,
  block: string,
  id: string,
): number | null {
  if (id === ROOT) return 0;
  const all = doc.sequence(block, true);
  const at = all.findIndex((e) => e.id === id);
  if (at < 0) return null; // Unknown/out-of-order presence must not invent a cursor at zero.
  const visible = new Set(doc.sequence(block).map((e) => e.id));
  return all
    .slice(0, at + 1)
    .filter((e) => visible.has(e.id))
    .reduce((n, e) => n + e.value.length, 0);
}
export const peerColors = ["#5b62b9", "#327b71", "#a26743", "#9366a3"];
export function peerColor(id: string) {
  let hash = 0;
  for (const c of id) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  return peerColors[hash % peerColors.length];
}
export function formatBlock(replica: Replica, block: string, kind: Kind): Op[] {
  if (!replica.doc.sequence().some((b) => b.id === block)) return [];
  return [replica.emit({ type: "KIND", block, value: kind })];
}
export function exportDocument(
  doc: CRDTDocument,
  title: string,
  markdown: boolean,
) {
  const escape = (s: string) => s.replace(/([\\`*_{}\[\]<>#+.!|~-])/g, "\\$1");
  const blocks = doc.sequence().map((b) => {
    const text = doc.text(b.id),
      kind = doc.kind(b);
    if (!markdown)
      return kind === "divider"
        ? "---"
        : kind === "checklist"
          ? `${doc.checked(b.id) ? "[x]" : "[ ]"} ${text}`
          : text;
    const clean = escape(text);
    if (kind === "code") {
      const ticks = "`".repeat(
        Math.max(3, ...[...text.matchAll(/`+/g)].map((m) => m[0].length + 1)),
      );
      return `${ticks}\n${text}\n${ticks}`;
    }
    if (kind === "divider") return "---";
    if (kind === "heading") return `## ${clean.replace(/\n/g, " ")}`;
    if (kind === "quote")
      return clean
        .split("\n")
        .map((l) => "> " + l)
        .join("\n");
    const prefix =
      kind === "bullet"
        ? "- "
        : kind === "number"
          ? "1. "
          : kind === "checklist"
            ? `- [${doc.checked(b.id) ? "x" : " "}] `
            : "";
    return prefix + clean.replace(/\n/g, prefix ? "\n    " : "\n");
  });
  return (
    (markdown ? "# " + escape(title) : title) +
    "\n\n" +
    blocks.join("\n\n") +
    "\n"
  );
}
export function safeFilename(title: string) {
  const name = title
    .normalize("NFKC")
    .replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, "_")
    .replace(/[. ]+$/g, "")
    .trim()
    .slice(0, 100)
    .replace(/[. ]+$/g, "");
  return !name || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(name)
    ? "CoEdit-document"
    : name;
}

/** Ordered numbering restarts after any non-number block. */
export function numberInList(doc: CRDTDocument, block: string) {
  let number = 0;
  for (const item of doc.sequence()) {
    number = doc.kind(item) === "number" ? number + 1 : 0;
    if (item.id === block) return number;
  }
  return 0;
}
