import {
  ChevronDown,
  Clock,
  FileText,
  Home,
  Plus,
  Search,
  Settings,
  Star,
  Users,
  Trash2,
  X,
} from "lucide-react";
import type { AppModel } from "../../hooks/useAppModel";
import { Avatar, Brand } from "../../ui";

export default function WorkspaceSidebar(
  model: Pick<
    AppModel,
    | "sidebar"
    | "setSidebar"
    | "setModal"
    | "demo"
    | "currentWorkspace"
    | "active"
    | "filter"
    | "setFilter"
    | "setActive"
    | "go"
    | "documents"
    | "openDocument"
    | "user"
  >,
) {
  const {
    sidebar,
    setSidebar,
    setModal,
    demo,
    currentWorkspace,
    active,
    filter,
    setFilter,
    setActive,
    go,
    documents,
    openDocument,
    user,
  } = model;

  return (
    <aside className={`sidebar ${sidebar ? "mobile-open" : ""}`}>
      <div className="sidebar-brand">
        <Brand />
        <button
          className="icon mobile-only"
          onClick={() => setSidebar(false)}
          aria-label="Close navigation"
        >
          <X size={18} />
        </button>
      </div>
      <button
        className="workspace-switch"
        onClick={() => setModal("workspace-switch")}
      >
        <span className="workspace-symbol">
          {demo ? "E" : (currentWorkspace?.name ?? "W")[0]}
        </span>
        <span>
          <strong>
            {demo
              ? "Engineering"
              : (currentWorkspace?.name ?? "Your workspace")}
          </strong>
          <small>{demo ? "Local browser demo" : "Team workspace"}</small>
        </span>
        <ChevronDown size={14} />
      </button>
      <button className="search-trigger" onClick={() => setModal("command")}>
        <Search size={16} />
        Search anything<kbd>⌘ K</kbd>
      </button>
      <nav className="side-nav">
        {[
          { id: "home", label: "Overview", icon: Home },
          { id: "recent", label: "Recent", icon: Clock },
          { id: "favorites", label: "Favorites", icon: Star },
          { id: "shared", label: "Shared with me", icon: Users },
          { id: "trash", label: "Trash", icon: Trash2 },
        ].map((item) => (
          <button
            className={!active && filter === item.id ? "selected" : ""}
            key={item.id}
            onClick={() => {
              setFilter(item.id);
              setActive(null);
              if (!demo) go("home");
              setSidebar(false);
            }}
          >
            <item.icon size={17} />
            {item.label}
            {item.id === "favorites" && (
              <span>{documents.filter((d) => d.favorite).length}</span>
            )}
          </button>
        ))}
      </nav>
      <div className="sidebar-section">
        <span>WORKSPACE</span>
        <button
          className="icon"
          aria-label="New document"
          onClick={() => setModal("new-document")}
        >
          <Plus size={16} />
        </button>
      </div>
      <div className="document-nav">
        {documents.map((d) => (
          <button
            className={active?.id === d.id ? "selected" : ""}
            key={d.id}
            onClick={() => void openDocument(d)}
          >
            <FileText size={16} />
            <span>{d.title}</span>
          </button>
        ))}
        <button
          className="add-document"
          onClick={() => setModal("new-document")}
        >
          <Plus size={16} />
          New document
        </button>
      </div>
      <div className="sidebar-bottom">
        <button className="invite-button" onClick={() => setModal("invite")}>
          <Users size={17} />
          <span>
            Better, together<small>Invite your teammates</small>
          </span>
          <Plus size={15} />
        </button>
        <div className="profile">
          <Avatar name={demo ? "Guest" : user!.name} />
          <span>
            {demo ? "Guest workspace" : user!.name}
            <small>{demo ? "Explore CoEdit" : "Personal settings"}</small>
          </span>
          <button
            className="icon"
            aria-label="Personal settings"
            title="Personal settings"
            onClick={() => setModal("settings")}
          >
            <Settings size={16} />
          </button>
        </div>
      </div>
    </aside>
  );
}
