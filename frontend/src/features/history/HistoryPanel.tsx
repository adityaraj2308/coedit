import { Plus } from "lucide-react";
import { api } from "../../api";
import type { AppModel } from "../../hooks/useAppModel";
import { Empty } from "../../ui";
import { ago } from "../../utils/date";

export default function HistoryPanel(
  model: Pick<
    AppModel,
    | "checkpoint"
    | "editable"
    | "versions"
    | "run"
    | "setPreview"
    | "demo"
    | "active"
    | "setModal"
  >,
) {
  const {
    checkpoint,
    editable,
    versions,
    run,
    setPreview,
    demo,
    active,
    setModal,
  } = model;
  if (!active) return null;
  return (
    <>
      <p className="panel-intro">A record of how your thinking evolved.</p>
      <button
        className="secondary checkpoint"
        onClick={() => void checkpoint()}
        disabled={!editable}
      >
        <Plus size={15} />
        Create checkpoint
      </button>
      <div className="versions">
        {versions.map((v) => (
          <button
            key={v.id}
            onClick={() =>
              void run(async () => {
                setPreview(
                  demo
                    ? v.snapshot
                    : await api(`/documents/${active.id}/versions/${v.id}`),
                );
                setModal("version:" + v.id);
              })
            }
          >
            <span className="version-dot" />
            <strong>{v.summary}</strong>
            <span>
              {ago(v.created_at)} · {v.name}
            </span>
            <small>Version {v.id.slice(0, 8)}</small>
          </button>
        ))}
        {!versions.length && (
          <Empty
            title="The story starts here"
            detail="Create your first checkpoint to capture this moment."
          />
        )}
      </div>
    </>
  );
}
