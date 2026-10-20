import { X } from "lucide-react";
import CommentsPanel from "../../features/comments/CommentsPanel";
import HistoryPanel from "../../features/history/HistoryPanel";
import type { AppModel } from "../../hooks/useAppModel";
export default function DetailPanel(
  model: Pick<
    AppModel,
    | "panel"
    | "comments"
    | "versions"
    | "setPanel"
    | "canComment"
    | "run"
    | "demo"
    | "active"
    | "setComments"
    | "setActiveBlock"
    | "refreshComments"
    | "activeBlock"
    | "members"
    | "notify"
    | "busy"
    | "checkpoint"
    | "editable"
    | "setPreview"
    | "setModal"
  >,
) {
  const { panel, comments, versions, setPanel } = model;

  return (
    <aside className="detail-panel">
      <div className="panel-head">
        <h2>
          {panel === "comments" ? "Conversations" : "Version history"}
          <span>
            {panel === "comments"
              ? comments.filter((c) => !c.resolved && !c.parent_id).length
              : versions.length}
          </span>
        </h2>
        <button
          className="icon"
          aria-label="Close panel"
          onClick={() => setPanel("")}
        >
          <X size={18} />
        </button>
      </div>
      {panel === "comments" ? (
        <CommentsPanel {...model} />
      ) : (
        <HistoryPanel {...model} />
      )}
    </aside>
  );
}
