import { peerColor } from "../../utils/editorTools";
import type { CSSProperties } from "react";
import {
  Check,
  History,
  MessageSquare,
  MoreHorizontal,
  Share2,
  Star,
  WifiOff,
} from "lucide-react";
import type { AppModel } from "../../hooks/useAppModel";
import { syncStatus } from "../../utils/syncStatus";

export default function DocumentToolbar(
  model: Pick<
    AppModel,
    | "client"
    | "demo"
    | "user"
    | "active"
    | "run"
    | "favorite"
    | "panel"
    | "showPanel"
    | "setModal"
  >,
) {
  const {
    client,
    demo,
    user,
    active,
    run,
    favorite,
    panel,
    showPanel,
    setModal,
  } = model;
  if (!active || !client) return null;
  return (
    <>
      <span
        className={`status ${client.offline ? "is-offline" : ""}`}
        role="status"
        title={client.pending.length + " pending operations"}
      >
        {client.offline ? (
          <WifiOff size={13} />
        ) : client.status === "Saved" || demo ? (
          <Check size={13} />
        ) : (
          <span className="spinner" />
        )}
        {syncStatus(client, demo)}
      </span>
      <span className="top-divider" />
      <div className="avatar-stack">
        <span
          className="avatar small"
          title={`${demo ? "Guest" : user!.name} · You`}
          style={{ background: peerColor(client.userId) }}
        >
          {(demo ? "Guest" : user!.name)
            .split(" ")
            .map((s) => s[0])
            .slice(0, 2)
            .join("")}
        </span>
        {[
          ...new Map(
            [...client.presence.values()]
              .filter((p) => p.userId !== client.userId)
              .map((p) => [p.userId, p]),
          ).values(),
        ]
          .slice(0, 4)
          .map((p) => (
            <button
              className="presence-follow"
              key={p.userId}
              style={{ "--peer-color": peerColor(p.userId) } as CSSProperties}
              title={`${p.name} · online${p.block ? " · Go to cursor" : ""}`}
              aria-label={`Go to ${p.name}'s cursor`}
              disabled={
                !p.block ||
                !client.replica.doc.sequence().some((b) => b.id === p.block)
              }
              onClick={() =>
                document
                  .querySelector(`[data-block="${p.block}"]`)
                  ?.scrollIntoView({ block: "center", behavior: "smooth" })
              }
            >
              <span
                className="avatar small"
                style={{ background: peerColor(p.userId) }}
              >
                {p.name
                  .split(" ")
                  .map((s) => s[0])
                  .slice(0, 2)
                  .join("")}
              </span>
            </button>
          ))}
      </div>
      <button
        className={`icon ${active.favorite ? "favorited" : ""}`}
        aria-label="Toggle favorite"
        onClick={() => void run(() => favorite(active))}
      >
        <Star size={17} />
      </button>
      <button
        className={`icon ${panel === "comments" ? "active" : ""}`}
        aria-label="Open comments"
        onClick={() => void showPanel("comments")}
      >
        <MessageSquare size={18} />
      </button>
      <button
        className={`icon ${panel === "history" ? "active" : ""}`}
        aria-label="Version history"
        onClick={() => void showPanel("history")}
      >
        <History size={18} />
      </button>
      <button className="primary compact" onClick={() => setModal("share")}>
        <Share2 size={14} />
        Share
      </button>
      <button
        className="icon"
        aria-label="Document settings"
        onClick={() => setModal("document-settings")}
      >
        <MoreHorizontal size={19} />
      </button>
    </>
  );
}
