import TrashView from "../features/workspaces/TrashView";
import { ArrowUpRight, Layers, X } from "lucide-react";
import AppDialogs from "../components/dialogs/AppDialogs";
import DetailPanel from "../components/layout/DetailPanel";
import WorkspaceHeader from "../components/layout/WorkspaceHeader";
import DocumentCanvas from "../features/editor/DocumentCanvas";
import Dashboard from "../features/workspaces/Dashboard";
import WorkspaceSidebar from "../features/workspaces/WorkspaceSidebar";
import type { AppModel } from "../hooks/useAppModel";
import { Toast } from "../ui";
export default function WorkspacePage(model: AppModel) {
  const {
    demo,
    setActive,
    go,
    error,
    modal,
    setError,
    active,
    client,
    panel,
    toast,
    route,
    busy,
  } = model;
  return (
    <div className="app-shell">
      <WorkspaceSidebar {...model} />
      <div className="workspace-main">
        <WorkspaceHeader {...model} />
        {demo && (
          <div className="demo-banner">
            <span>
              <Layers size={14} /> Demo Mode <b>·</b> Edits sync between tabs on
              this device
            </span>
            <button
              onClick={() => {
                setActive(null);
                go("register");
              }}
            >
              Create account to collaborate <ArrowUpRight size={13} />
            </button>
          </div>
        )}
        {error && !modal && (
          <div className="notice error" role="alert">
            {error}
            <button
              className="icon"
              aria-label="Dismiss error"
              onClick={() => setError("")}
            >
              <X size={14} />
            </button>
          </div>
        )}
        <div className="content-layout">
          <main className="content-scroll">
            {route.startsWith("document/") && (!active || !client) && busy ? (
              <div className="empty" role="status">
                Loading your document…
              </div>
            ) : active && client ? (
              <DocumentCanvas {...model} />
            ) : model.filter === "trash" ? (
              <TrashView
                demo={demo}
                onChanged={async () => {
                  await model.loadDocs();
                }}
                notify={model.notify}
              />
            ) : (
              <Dashboard {...model} />
            )}
          </main>
          {panel && active && <DetailPanel {...model} />}
        </div>
      </div>
      {modal && <AppDialogs {...model} />}
      <Toast message={toast} />
    </div>
  );
}
