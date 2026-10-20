import { BookOpen, Command, Lock, MoreHorizontal } from "lucide-react";
import { useState } from "react";
import DocumentTitle from "./DocumentTitle";
import FormattingToolbar from "./FormattingToolbar";
import Editor from "../../Editor";
import type { AppModel } from "../../hooks/useAppModel";
import { Avatar } from "../../ui";
import { syncStatus } from "../../utils/syncStatus";
import { ago } from "../../utils/date";
export default function DocumentCanvas(
  model: Pick<
    AppModel,
    | "setActive"
    | "active"
    | "client"
    | "demo"
    | "user"
    | "setModal"
    | "editable"
    | "setActiveBlock"
    | "activeBlock"
    | "setPanel"
  >,
) {
  const {
    active,
    setActive,
    client,
    demo,
    user,
    setModal,
    editable,
    setActiveBlock,
    activeBlock,
    setPanel,
  } = model;
  const [wide, setWide] = useState(
    () => localStorage.getItem("coedit-editor-width") !== "comfortable",
  );
  if (!active || !client) return null;
  return (
    <>
      <article className={`document-page ${wide ? "" : "comfortable"}`}>
        <div className="doc-kicker">
          <span className="document-icon">
            <BookOpen size={22} />
          </span>
          <span>THE ENGINEERING NOTEBOOK</span>
          <button
            className="text-button"
            aria-label="Edit document title and visibility"
            onClick={() => setModal("document-settings")}
          >
            <MoreHorizontal size={18} />
          </button>
        </div>
        <DocumentTitle
          key={active.id}
          active={active}
          setActive={setActive}
          editable={!!editable}
          demo={demo}
          offline={client.offline}
        />
        <div className="document-byline">
          <Avatar name={demo ? "Aditya" : user!.name} size="tiny-avatar" />
          <span>{demo ? "Aditya" : user!.name}</span>
          <span className="dot-separator">·</span>
          <span>
            {demo
              ? "A space for ideas that connect"
              : `Updated ${ago(active.updated_at)}`}
          </span>
          <span className="doc-role">
            <Lock size={11} />
            {active.role.toLowerCase()}
          </span>
        </div>
        <div className="document-rule" />
        <FormattingToolbar
          client={client}
          editable={!!editable}
          block={activeBlock}
          wide={wide}
          onWidth={() => {
            setWide(!wide);
            localStorage.setItem(
              "coedit-editor-width",
              wide ? "comfortable" : "wide",
            );
          }}
        />
        <Editor
          client={client}
          editable={!!editable}
          onActive={setActiveBlock}
          onComment={(block) => {
            setActiveBlock(block);
            setPanel("comments");
          }}
        />
        <p className="tiny">
          Block formatting syncs with your team. Inline formatting and
          collaborative undo/redo are not supported yet.
        </p>
        <div className="document-footer">
          <span>
            {
              client.replica.doc
                .sequence()
                .map((b) => client.replica.doc.text(b.id))
                .join(" ")
                .split(/\s+/)
                .filter(Boolean).length
            }{" "}
            words
          </span>
          <span>
            <Command size={12} /> / for block commands
          </span>
        </div>
      </article>
      <div className="connection-tray" role="status">
        <span className={client.offline ? "offline-dot" : "online-dot"} />
        <span>{syncStatus(client, demo)}</span>
      </div>
    </>
  );
}
