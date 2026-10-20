import type { DocumentMeta } from "../types/api.ts";
export type Alignment = "left" | "center" | "right";
export type AlignmentMetadata = Pick<
  DocumentMeta,
  "id" | "title_alignment" | "title_alignment_version"
>;
/** Ignore old HTTP responses after concurrent writes or a document switch. */
export function mergeTitleAlignment(
  current: DocumentMeta | null,
  incoming: AlignmentMetadata,
) {
  if (
    !current ||
    current.id !== incoming.id ||
    (incoming.title_alignment_version ?? 0) <
      (current.title_alignment_version ?? 0)
  )
    return current;
  return {
    ...current,
    title_alignment: incoming.title_alignment ?? "left",
    title_alignment_version: incoming.title_alignment_version ?? 0,
  };
}
