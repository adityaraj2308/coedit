import { Plus, Type } from "lucide-react";
import { kinds, ROOT, type Kind } from "../../crdt";
import type { EditorClient } from "../../demo";
import { formatBlock } from "../../utils/editorTools";
const labels: Record<Kind, string> = {
  paragraph: "Paragraph",
  heading: "Heading",
  bullet: "Bullet list",
  number: "Numbered list",
  checklist: "Checklist",
  quote: "Block quote",
  code: "Code block",
  divider: "Divider",
};
export default function FormattingToolbar({
  client,
  editable,
  block,
  wide,
  onWidth,
}: {
  client: EditorClient;
  editable: boolean;
  block: string;
  wide: boolean;
  onWidth: () => void;
}) {
  const current = client.replica.doc.sequence().find((b) => b.id === block);
  const kind = current ? client.replica.doc.kind(current) : "paragraph";
  function focus(id: string) {
    requestAnimationFrame(() =>
      document
        .querySelector<HTMLTextAreaElement>(`[data-block="${id}"]`)
        ?.focus(),
    );
  }
  return (
    <div
      className="format-toolbar"
      role="group"
      aria-label="Document formatting"
    >
      <Type size={16} aria-hidden="true" />
      <select
        aria-label="Active block format"
        value={kind}
        disabled={!editable || !current}
        onChange={(e) => {
          void client.submit(
            formatBlock(client.replica, block, e.target.value as Kind),
          );
          focus(block);
        }}
      >
        {kinds.map((k) => (
          <option key={k} value={k}>
            {labels[k]}
          </option>
        ))}
      </select>
      <button
        className="text-button"
        title="Clear block formatting"
        disabled={!editable || !current}
        onClick={() => {
          void client.submit(formatBlock(client.replica, block, "paragraph"));
          focus(block);
        }}
      >
        Plain text
      </button>
      <button
        className="text-button"
        disabled={!editable}
        onClick={() => {
          const op = client.replica.insertBlock(
            current?.id ?? client.replica.doc.sequence().at(-1)?.id ?? ROOT,
          );
          void client.submit([op]);
          focus(op.id);
        }}
      >
        <Plus size={14} />
        Block
      </button>
      <button
        className="text-button"
        aria-pressed={wide}
        onClick={onWidth}
        title="Change editor width"
      >
        {wide ? "Wide width" : "Comfortable width"}
      </button>
      {!editable && <span className="tiny">Read only</span>}
    </div>
  );
}
