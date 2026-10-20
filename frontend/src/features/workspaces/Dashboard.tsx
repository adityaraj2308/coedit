import {
  ArrowUpRight,
  FileText,
  Plus,
  Search,
  Star,
  Users,
} from "lucide-react";
import type { AppModel } from "../../hooks/useAppModel";
import { Avatar, Empty } from "../../ui";
import { ago } from "../../utils/date";

export default function Dashboard(
  model: Pick<
    AppModel,
    | "filter"
    | "user"
    | "setModal"
    | "query"
    | "setQuery"
    | "busy"
    | "visibleDocs"
    | "openDocument"
    | "currentWorkspace"
    | "run"
    | "favorite"
    | "activity"
  >,
) {
  const {
    filter,
    user,
    setModal,
    query,
    setQuery,
    busy,
    visibleDocs,
    openDocument,
    currentWorkspace,
    run,
    favorite,
    activity,
  } = model;

  return (
    <div className="dashboard">
      <div className="dashboard-heading">
        <div className="section-label">YOUR SHARED SPACE</div>
        <h1>
          {filter === "home"
            ? `Room for your next idea${user?.name ? ", " + user.name.split(" ")[0] : ""}.`
            : filter === "shared"
              ? "Shared with you."
              : filter === "favorites"
                ? "Keep the good ideas close."
                : "Pick up where you left off."}
        </h1>
        <p>A little clarity. A shared direction. A place to begin.</p>
      </div>
      <div className="dashboard-actions">
        <button
          className="quick-create"
          onClick={() => setModal("new-document")}
        >
          <span>
            <Plus size={20} />
          </span>
          <div>
            <strong>A fresh page</strong>
            <small>Make something worth sharing</small>
          </div>
          <ArrowUpRight size={18} />
        </button>
        <button className="quick-create" onClick={() => setModal("invite")}>
          <span>
            <Users size={20} />
          </span>
          <div>
            <strong>Bring your team</strong>
            <small>Good thinking is a team sport</small>
          </div>
          <ArrowUpRight size={18} />
        </button>
      </div>
      <div className="section-heading">
        <h2>{filter === "favorites" ? "Your favorites" : "Your documents"}</h2>
        <label className="inline-search">
          <Search size={15} />
          <input
            placeholder="Find a document…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search documents"
          />
        </label>
      </div>
      {busy ? (
        <div className="editor-skeleton">
          <i />
          <i />
          <i />
        </div>
      ) : visibleDocs.length ? (
        <div className="document-table">
          <div className="table-head">
            <span>NAME</span>
            <span>WORKSPACE</span>
            <span>UPDATED</span>
            <span />
          </div>
          {[...visibleDocs]
            .sort((a, b) =>
              filter === "recent"
                ? String(b.opened_at ?? "").localeCompare(
                    String(a.opened_at ?? ""),
                  )
                : 0,
            )
            .map((d) => (
              <div className="document-row" key={d.id}>
                <button onClick={() => void openDocument(d)}>
                  <span className="file-symbol">
                    <FileText size={19} />
                  </span>
                  <span>
                    <strong>{d.title}</strong>
                    <small>{d.role.toLowerCase()} access</small>
                  </span>
                </button>
                <span>
                  {d.workspace_name ?? currentWorkspace?.name ?? "Engineering"}
                </span>
                <span>{ago(d.updated_at)}</span>
                <button
                  className={`icon ${d.favorite ? "favorited" : ""}`}
                  aria-label={`Favorite ${d.title}`}
                  onClick={() => void run(() => favorite(d))}
                >
                  <Star size={16} />
                </button>
              </div>
            ))}
        </div>
      ) : (
        <Empty
          title={
            query
              ? "No matching documents"
              : "A blank page is a good beginning."
          }
          detail={
            query
              ? "Try another title, or use the command palette for content search."
              : "Create a document and invite someone to think with you."
          }
        >
          <button
            className="secondary"
            onClick={() => setModal("new-document")}
          >
            Create your first document
          </button>
        </Empty>
      )}
      <div className="activity-section">
        <h2>Workspace activity</h2>
        {activity.length ? (
          activity.slice(0, 5).map((a) => (
            <div className="activity-row" key={a.id}>
              <Avatar name={a.name} />
              <p>
                <strong>{a.name}</strong> {a.action.toLowerCase()}
                <small>
                  {a.title} · {ago(a.created_at)}
                </small>
              </p>
            </div>
          ))
        ) : (
          <p className="muted">
            A quiet start. Your team’s milestones will appear here.
          </p>
        )}
      </div>
    </div>
  );
}
