import {
  anchorAt as anchoredAt,
  anchorOffset,
  peerColor,
  numberInList,
} from "./utils/editorTools";
import type { CSSProperties } from "react";
import {
  Check,
  Code,
  GripVertical,
  Heading2,
  List,
  ListOrdered,
  MessageSquare,
  Minus,
  Plus,
  Quote,
  Square,
  Trash2,
  Type,
  WifiOff,
} from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Element, Kind, Op } from "./crdt";
import { ROOT, kinds } from "./crdt";
import type { EditorClient } from "./demo";
const icons = {
  paragraph: Type,
  heading: Heading2,
  bullet: List,
  number: ListOrdered,
  quote: Quote,
  code: Code,
  divider: Minus,
  checklist: Square,
};
const labels = {
  paragraph: "Text",
  heading: "Heading",
  bullet: "Bullet list",
  number: "Numbered list",
  quote: "Quote",
  code: "Code",
  divider: "Divider",
  checklist: "Checklist",
};
export default function Editor({
  client,
  editable,
  onComment,
  onActive,
}: {
  client: EditorClient;
  editable: boolean;
  onComment: (block: string) => void;
  onActive: (block: string) => void;
}) {
  const [menu, setMenu] = useState<string | null>(null);
  const doc = client.replica.doc,
    blocks = doc.sequence();
  function submit(ops: Op[]) {
    void client.submit(ops);
  }
  function add(after: string = ROOT) {
    const op = client.replica.insertBlock(after);
    submit([op]);
    setTimeout(
      () =>
        document
          .querySelector<HTMLTextAreaElement>(`[data-block="${op.id}"]`)
          ?.focus(),
      30,
    );
  }
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "/") {
        e.preventDefault();
        const block = (document.activeElement as HTMLElement)?.dataset.block;
        if (block) setMenu(block);
      }
      if (e.key === "Escape") setMenu(null);
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, []);
  useEffect(() => {
    if (!menu) return;
    const dismiss = (event: PointerEvent) => {
      const target = event.target;
      if (
        target instanceof Element &&
        !target.closest(".block-menu, [data-block-menu-trigger]")
      )
        setMenu(null);
    };
    const navigate = () => setMenu(null);
    document.addEventListener("pointerdown", dismiss);
    window.addEventListener("hashchange", navigate);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      window.removeEventListener("hashchange", navigate);
    };
  }, [menu]);
  if (!client.ready)
    return (
      <div className="editor-skeleton">
        <i />
        <i />
        <i />
        <i />
      </div>
    );
  return (
    <div className="blocks">
      {client.error && (
        <div className="notice error" role="alert">
          {client.error}
        </div>
      )}
      {client.offline && (
        <div className="notice offline">
          <WifiOff size={16} />
          <span>
            You’re offline. Keep writing — your edits are saved on this device.
          </span>
        </div>
      )}
      {blocks.length === 0 && (
        <button
          className="new-block empty-block"
          onClick={() => add()}
          disabled={!editable}
        >
          <Plus size={16} />
          {editable ? "Start with a thought…" : "This document is empty"}
        </button>
      )}
      {blocks.map((b, index) => {
        const kind = doc.kind(b),
          Icon = icons[kind];
        return (
          <div className={`block-wrap kind-${kind}`} key={b.id}>
            <div className="block-tools">
              {editable && (
                <>
                  <button
                    className="icon"
                    aria-label="Add block below"
                    onClick={() => add(b.id)}
                  >
                    <Plus size={15} />
                  </button>
                  <button
                    className="icon"
                    data-block-menu-trigger
                    aria-haspopup="menu"
                    aria-expanded={menu === b.id}
                    aria-label={`Change ${labels[kind]} block`}
                    onClick={() => setMenu(menu === b.id ? null : b.id)}
                  >
                    <GripVertical size={15} />
                  </button>
                </>
              )}
            </div>
            {kind === "divider" ? (
              <hr className="divider" />
            ) : (
              <BlockText
                key={b.id}
                block={b}
                kind={kind}
                index={index}
                client={client}
                editable={editable}
                onActive={() => onActive(b.id)}
                onEnter={() => add(b.id)}
                onCommands={() => setMenu(b.id)}
              />
            )}
            <button
              className="block-comment icon"
              onClick={() => onComment(b.id)}
              aria-label="Comment on block"
            >
              <MessageSquare size={15} />
            </button>
            {menu === b.id && (
              <div className="block-menu" role="menu" aria-label="Block type">
                <div className="menu-label">TURN INTO</div>
                {kinds.map((k) => {
                  const I = icons[k];
                  return (
                    <button
                      role="menuitem"
                      onPointerDown={(event) => event.preventDefault()}
                      key={k}
                      onClick={() => {
                        const ops = [
                          client.replica.emit({
                            type: "KIND",
                            block: b.id,
                            value: k,
                          }),
                        ];
                        if (doc.text(b.id).startsWith("/"))
                          ops.push(...client.replica.edit(b.id, ""));
                        submit(ops);
                        setMenu(null);
                      }}
                    >
                      <I size={16} />
                      {labels[k]}
                      {kind === k && <Check size={14} />}
                    </button>
                  );
                })}
                <hr />
                <button
                  className="danger"
                  onClick={() => {
                    submit([client.replica.emit({ type: "B-", target: b.id })]);
                    setMenu(null);
                  }}
                >
                  <Trash2 size={15} />
                  Delete block
                </button>
              </div>
            )}
          </div>
        );
      })}
      {editable && blocks.length > 0 && (
        <button className="new-block" onClick={() => add(blocks.at(-1)!.id)}>
          <Plus size={15} /> Click to add a block{" "}
          <span>or use / for commands</span>
        </button>
      )}
    </div>
  );
}
function BlockText({
  block,
  kind,
  index,
  client,
  editable,
  onActive,
  onEnter,
  onCommands,
}: {
  block: Element;
  kind: Kind;
  index: number;
  client: EditorClient;
  editable: boolean;
  onActive: () => void;
  onEnter: () => void;
  onCommands: () => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const selected = useRef<{
    anchor: string;
    focus: string;
    start: number;
    end: number;
  } | null>(null);
  const composing = useRef(false);
  const baseline = useRef<Element[]>([]);
  const [draft, setDraft] = useState<string | null>(null);
  const doc = client.replica.doc,
    text = doc.text(block.id),
    elements = doc.sequence(block.id);
  const peers = [...client.presence.values()].filter(
    (p) => p.block === block.id && p.userId !== client.userId,
  );
  function anchorAt(offset: number) {
    return anchoredAt(doc, block.id, offset);
  }
  function offsetOf(id: string, fallback: number) {
    return anchorOffset(doc, block.id, id) ?? Math.min(fallback, text.length);
  }
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    node.style.height = "0px";
    node.style.height = node.scrollHeight + "px";
    if (
      document.activeElement === node &&
      selected.current &&
      !composing.current
    ) {
      const s = selected.current;
      node.setSelectionRange(
        offsetOf(s.anchor, s.start),
        offsetOf(s.focus, s.end),
      );
    }
  }, [text, draft, kind]);
  function selection() {
    const node = ref.current;
    if (!node) return;
    selected.current = {
      anchor: anchorAt(node.selectionStart),
      focus: anchorAt(node.selectionEnd),
      start: node.selectionStart,
      end: node.selectionEnd,
    };
    client.cursorUpdate(
      block.id,
      selected.current.anchor,
      selected.current.focus,
    );
  }
  function edit(value: string) {
    void client.submit(client.replica.edit(block.id, value));
    selected.current = null;
    if (/^\/(heading|bullet|number|code|quote|checklist)?$/.test(value))
      onCommands();
  }
  const markers = peers
    .map((p) => ({
      p,
      start: anchorOffset(doc, block.id, p.anchor),
      end: anchorOffset(doc, block.id, p.focus),
    }))
    .filter(
      (m): m is { p: typeof m.p; start: number; end: number } =>
        m.start !== null && m.end !== null,
    );
  let mirrorOffset = 0;
  return (
    <div className="block-content">
      {kind === "checklist" && (
        <button
          className={`check-box ${doc.checked(block.id) ? "checked" : ""}`}
          aria-label="Toggle checklist item"
          aria-pressed={doc.checked(block.id)}
          disabled={!editable}
          onClick={() =>
            void client.submit([
              client.replica.emit({
                type: "CHECK",
                block: block.id,
                value: String(!doc.checked(block.id)),
              }),
            ])
          }
        >
          {doc.checked(block.id) && <Check size={12} />}
        </button>
      )}
      {kind === "bullet" && <span className="list-marker">•</span>}
      {kind === "number" && (
        <span className="list-marker">{numberInList(doc, block.id)}.</span>
      )}
      <div className="text-wrap">
        <div className="cursor-mirror" aria-hidden="true">
          {[...text].map((char, i) => {
            const pos = mirrorOffset;
            mirrorOffset += char.length;
            const carets = markers.filter((m) => m.end === pos);
            const highlighted = markers.find(
              (m) =>
                pos >= Math.min(m.start, m.end) &&
                pos < Math.max(m.start, m.end),
            );
            return (
              <span
                key={i}
                style={
                  highlighted
                    ? ({
                        "--peer-color": peerColor(highlighted.p.userId),
                      } as CSSProperties)
                    : undefined
                }
                className={highlighted ? "remote-selection" : ""}
              >
                {carets.map((m) => (
                  <span
                    key={m.p.session}
                    style={
                      { "--peer-color": peerColor(m.p.userId) } as CSSProperties
                    }
                    className="remote-caret"
                  >
                    <b>{m.p.name}</b>
                  </span>
                ))}
                {char}
              </span>
            );
          })}
          {markers
            .filter((m) => m.end >= text.length)
            .map((m) => (
              <span
                className="remote-caret"
                style={
                  { "--peer-color": peerColor(m.p.userId) } as CSSProperties
                }
                key={m.p.session}
              >
                <b>{m.p.name}</b>
              </span>
            ))}
          {"\u200b"}
        </div>
        <textarea
          ref={ref}
          data-block={block.id}
          aria-label={`${labels[kind]} block ${index + 1}`}
          spellCheck={kind !== "code"}
          rows={1}
          readOnly={!editable}
          value={draft ?? text}
          placeholder={editable ? "Write something, or / for commands…" : ""}
          onFocus={() => {
            onActive();
            selection();
          }}
          onSelect={selection}
          onClick={selection}
          onKeyUp={selection}
          onCompositionStart={() => {
            composing.current = true;
            baseline.current = elements;
            setDraft(text);
          }}
          onCompositionEnd={(e) => {
            composing.current = false;
            const value = e.currentTarget.value;
            setDraft(null);
            void client.submit(
              client.replica.edit(block.id, value, baseline.current),
            );
            selected.current = null;
          }}
          onBeforeInput={(e) => {
            const type = (e.nativeEvent as InputEvent).inputType;
            if (type === "historyUndo" || type === "historyRedo")
              e.preventDefault();
          }}
          onChange={(e) => {
            if (composing.current) setDraft(e.target.value);
            else edit(e.target.value);
          }}
          onKeyDown={(e) => {
            if (
              (e.ctrlKey || e.metaKey) &&
              (e.key.toLowerCase() === "z" || e.key.toLowerCase() === "y")
            ) {
              e.preventDefault();
              return;
            }
            if (composing.current) return;
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              kind !== "code" &&
              editable
            ) {
              e.preventDefault();
              const node = e.currentTarget,
                tail = text.slice(node.selectionEnd);
              const ops = client.replica.edit(
                block.id,
                text.slice(0, node.selectionStart),
              );
              const b = client.replica.insertBlock(
                block.id,
                kind === "heading" ? "paragraph" : kind,
              );
              ops.push(b, ...client.replica.edit(b.id, tail));
              void client.submit(ops);
              setTimeout(
                () =>
                  document
                    .querySelector<HTMLTextAreaElement>(
                      `[data-block="${b.id}"]`,
                    )
                    ?.focus(),
                20,
              );
            }
            if (e.key === "Backspace" && text === "" && editable) {
              e.preventDefault();
              const all = doc.sequence(),
                prev = all[all.findIndex((b) => b.id === block.id) - 1];
              void client.submit([
                client.replica.emit({ type: "B-", target: block.id }),
              ]);
              if (prev)
                setTimeout(
                  () =>
                    document
                      .querySelector<HTMLTextAreaElement>(
                        `[data-block="${prev.id}"]`,
                      )
                      ?.focus(),
                  20,
                );
            }
          }}
        />
      </div>
    </div>
  );
}
