import { Bell, ChevronRight, Menu, Plus } from "lucide-react";
import { api } from "../../api";
import DocumentToolbar from "../../features/editor/DocumentToolbar";
import type { AppModel } from "../../hooks/useAppModel";
export default function WorkspaceHeader(
  model: Pick<
    AppModel,
    | "setSidebar"
    | "demo"
    | "currentWorkspace"
    | "active"
    | "filter"
    | "client"
    | "user"
    | "run"
    | "favorite"
    | "panel"
    | "showPanel"
    | "setModal"
    | "setNotifications"
  >,
) {
  const {
    setSidebar,
    demo,
    currentWorkspace,
    active,
    filter,
    client,
    run,
    setModal,
    setNotifications,
  } = model;

  return (
    <header className="topbar">
      <button
        className="icon mobile-only"
        aria-label="Open navigation"
        onClick={() => setSidebar(true)}
      >
        <Menu size={19} />
      </button>
      <div className="breadcrumb">
        <span>
          {demo ? "Engineering" : (currentWorkspace?.name ?? "Workspace")}
        </span>
        <ChevronRight size={13} />
        <strong>
          {active
            ? "Knowledge base"
            : filter === "home"
              ? "Overview"
              : filter === "shared"
                ? "Shared with me"
                : filter[0].toUpperCase() + filter.slice(1)}
        </strong>
      </div>
      <div className="top-actions">
        {active && client ? (
          <DocumentToolbar {...model} />
        ) : (
          <>
            <button
              className="icon"
              aria-label="Notifications"
              onClick={() =>
                void run(async () => {
                  if (!demo) setNotifications(await api("/notifications"));
                  setModal("notifications");
                })
              }
            >
              <Bell size={18} />
            </button>
            <button
              className="primary compact"
              onClick={() => setModal("new-document")}
            >
              <Plus size={15} />
              New document
            </button>
          </>
        )}
      </div>
    </header>
  );
}
