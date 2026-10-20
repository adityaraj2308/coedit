import type { Snapshot } from "../../crdt";
import { CRDTDocument } from "../../crdt";
export default function SnapshotView({ snapshot }: { snapshot: Snapshot }) {
  const doc = new CRDTDocument(snapshot);
  return (
    <div className="snapshot-view">
      {doc.sequence().map((b) => {
        const k = doc.kind(b),
          text = doc.text(b.id);
        return k === "heading" ? (
          <h2 key={b.id}>{text}</h2>
        ) : k === "quote" ? (
          <blockquote key={b.id}>{text}</blockquote>
        ) : k === "code" ? (
          <pre key={b.id}>{text}</pre>
        ) : k === "divider" ? (
          <hr key={b.id} />
        ) : (
          <p key={b.id}>
            {k === "checklist"
              ? doc.checked(b.id)
                ? "☑ "
                : "☐ "
              : k === "bullet"
                ? "• "
                : ""}
            {text}
          </p>
        );
      })}
    </div>
  );
}
