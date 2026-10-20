import { useState } from "react";
import DeleteAccount from "./DeleteAccount";
import { exportDocument, safeFilename } from "../../utils/editorTools";
import { ChevronRight, LogOut, Moon, Plus, Sun } from "lucide-react";
import type { DocumentMeta, Workspace } from "../../api";
import { api, ApiError } from "../../api";
import SnapshotView from "../../features/history/SnapshotView";
import ShareForm from "../../features/sharing/ShareForm";
import WorkspaceSettings from "../../features/workspaces/WorkspaceSettings";
import InviteForm from "../../features/workspaces/InviteForm";
import type { AppModel } from "../../hooks/useAppModel";
import { Avatar, Empty, Modal } from "../../ui";
import CommandPalette from "../CommandPalette";

export default function AppDialogs(
  model: Pick<
    AppModel,
    | "modal"
    | "closeModal"
    | "backModal"
    | "canGoBack"
    | "error"
    | "documents"
    | "demo"
    | "workspace"
    | "openDocument"
    | "setTheme"
    | "theme"
    | "setModal"
    | "run"
    | "loadDocs"
    | "busy"
    | "setWorkspaces"
    | "setWorkspace"
    | "notify"
    | "workspaces"
    | "setActive"
    | "go"
    | "setError"
    | "active"
    | "members"
    | "user"
    | "client"
    | "setUser"
    | "notifications"
    | "preview"
  >,
) {
  const [documentDraft, setDocumentDraft] = useState("");
  const [resumeDocument, setResumeDocument] = useState(false);
  const {
    modal,
    closeModal,
    backModal,
    canGoBack,
    error,
    documents,
    demo,
    workspace,
    openDocument,
    setTheme,
    theme,
    setModal,
    run,
    loadDocs,
    busy,
    setWorkspaces,
    setWorkspace,
    notify,
    workspaces,
    setActive,
    go,
    setError,
    active,
    members,
    user,
    client,
    setUser,
    notifications,
    preview,
  } = model;

  return (
    <Modal
      title={
        modal.startsWith("version:")
          ? "A moment in your document"
          : ({
              command: "Find your next thought",
              "new-document": "A fresh page",
              "new-workspace": "Create a workspace",
              "workspace-switch": "Your workspaces",
              invite: "Better, together",
              share: "Share this document",
              settings: "Your settings",
              "delete-account": "Delete account",
              "workspace-settings": "Workspace settings",
              "document-settings": "Document settings",
              notifications: "Your notifications",
            }[modal] ?? "CoEdit")
      }
      backInHeader={modal === "new-workspace"}
      onClose={closeModal}
      onBack={canGoBack ? backModal : undefined}
      busy={busy}
      dismissible={modal !== "delete-account"}
      wide={modal.startsWith("version:")}
    >
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {modal === "delete-account" && !demo && (
        <DeleteAccount
          onCancel={backModal}
          onDeleted={() => {
            client?.stop();
            if (user) {
              localStorage.removeItem("coedit-documents:" + user.id);
              localStorage.removeItem("coedit-workspaces:" + user.id);
            }
            setUser(null);
            localStorage.removeItem("coedit-account");
            setActive(null);
            closeModal();
            go("landing");
            notify("Your account has been deleted.");
          }}
        />
      )}
      {modal === "command" && (
        <CommandPalette
          documents={documents}
          demo={demo}
          workspace={workspace}
          onOpen={(d) => {
            void openDocument(d);
            closeModal();
          }}
          onAction={(a) => {
            if (a === "theme") {
              setTheme(theme === "light" ? "dark" : "light");
              closeModal();
            } else setModal(a);
          }}
        />
      )}
      {modal === "new-document" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const title = String(new FormData(e.currentTarget).get("title"));
            void run(async () => {
              if (demo)
                throw Error(
                  "Create a team account to add documents. The browser demo has one shared document.",
                );
              if (!workspace) {
                setResumeDocument(true);
                setModal("new-workspace");
                return;
              }
              const d = await api<DocumentMeta>("/documents", "POST", {
                title,
                workspaceId: workspace,
              });
              await loadDocs();
              closeModal();
              void openDocument(d);
            });
          }}
        >
          <p className="muted">Every idea deserves a little space.</p>
          <label>
            Document title
            <input
              name="title"
              value={documentDraft}
              onChange={(e) => setDocumentDraft(e.target.value)}
              placeholder="Untitled idea"
              required
              maxLength={200}
            />
          </label>
          <button className="primary full" disabled={busy}>
            Create document
          </button>
        </form>
      )}
      {modal === "new-workspace" && (
        <form
          key="new-workspace"
          autoComplete="off"
          onSubmit={(e) => {
            e.preventDefault();
            const name = String(new FormData(e.currentTarget).get("name"));
            void run(async () => {
              if (demo) throw Error("Create an account to save workspaces.");
              const w = await api<Workspace>("/workspaces", "POST", {
                name,
              });
              setWorkspaces((ws) => [...ws, w]);
              setWorkspace(w.id);
              if (resumeDocument) {
                setResumeDocument(false);
                backModal();
              } else closeModal();
              notify("Workspace created");
            });
          }}
        >
          <label>
            Workspace name
            <input
              name="name"
              required
              maxLength={120}
              autoComplete="off"
              defaultValue=""
              placeholder="Engineering"
            />
          </label>
          <button className="primary full" disabled={busy}>
            Create workspace
          </button>
        </form>
      )}
      {modal === "workspace-switch" && (
        <div className="workspace-options">
          {(demo
            ? [{ id: "demo", name: "Engineering", role: "OWNER" }]
            : workspaces
          ).map((w) => (
            <button
              key={w.id}
              onClick={() => {
                setWorkspace(w.id);
                setActive(null);
                if (!demo) go("home");
                closeModal();
              }}
            >
              <span className="workspace-symbol">{w.name[0]}</span>
              <span>
                {w.name}
                <small>{w.role.toLowerCase()}</small>
              </span>
              <ChevronRight size={16} />
            </button>
          ))}
          <button onClick={() => setModal("new-workspace")}>
            <Plus size={17} />
            Create a workspace
          </button>
        </div>
      )}
      {modal === "invite" && (
        <InviteForm
          workspace={workspace}
          demo={demo}
          onError={setError}
          notify={notify}
        />
      )}
      {modal === "share" && active && (
        <ShareForm
          canInvite={
            workspaces.find((w) => w.id === active.workspace_id)?.role ===
            "OWNER"
          }
          doc={active}
          members={members}
          demo={demo}
          notify={notify}
          onError={setError}
        />
      )}
      {modal === "workspace-settings" &&
        !demo &&
        user &&
        workspaces.find((w) => w.id === workspace) && (
          <WorkspaceSettings
            workspace={workspaces.find((w) => w.id === workspace)!}
            userId={user.id}
            onError={setError}
            notify={notify}
            onChanged={async () => {
              const ws = await api<Workspace[]>("/workspaces");
              setWorkspaces(ws);
              if (!ws.some((w) => w.id === workspace)) {
                setWorkspace(ws[0]?.id ?? "");
                setActive(null);
                go("home");
                closeModal();
              }
              await loadDocs(
                ws.some((w) => w.id === workspace)
                  ? workspace
                  : (ws[0]?.id ?? ""),
              );
            }}
          />
        )}
      {modal === "settings" && (
        <div className="settings-content">
          <div className="settings-profile">
            <Avatar name={demo ? "Guest" : user!.name} />
            <div>
              <strong>{demo ? "Guest" : user!.name}</strong>
              <p>{demo ? "A local space to explore" : user!.email}</p>
            </div>
          </div>
          {!demo && workspace && (
            <button
              className="secondary full"
              onClick={() => setModal("workspace-settings")}
            >
              Manage workspace and members
            </button>
          )}
          <label>Appearance</label>
          <div className="theme-options">
            <button
              className={theme === "light" ? "selected" : ""}
              onClick={() => setTheme("light")}
            >
              <Sun size={18} />
              Light
            </button>
            <button
              className={theme === "dark" ? "selected" : ""}
              onClick={() => setTheme("dark")}
            >
              <Moon size={18} />
              Dark
            </button>
          </div>
          <div className="shortcut-list">
            <span>
              Command palette<kbd>⌘ / Ctrl K</kbd>
            </span>
            <span>
              Checkpoint<kbd>⌘ / Ctrl S</kbd>
            </span>
            <span>
              Block commands<kbd>⌘ / Ctrl /</kbd>
            </span>
          </div>
          <h3>Session</h3>
          <button
            className="secondary full"
            onClick={() =>
              void run(async () => {
                if (!demo) {
                  try {
                    await api("/auth/logout", "POST");
                  } catch (e) {
                    if (!(e instanceof ApiError && e.status === 401)) throw e;
                  }
                }
                client?.stop();
                setUser(null);
                localStorage.removeItem("coedit-account");
                setActive(null);
                closeModal();
                go("landing");
              })
            }
          >
            <LogOut size={16} />
            {demo ? "Leave demo" : "Log out"}
          </button>
          {!demo && (
            <p className="tiny">
              Logging out ends all sessions for this account.
            </p>
          )}
          {!demo && (
            <div className="danger-zone">
              <h3>
                <span aria-hidden="true">⚠</span> Danger Zone
              </h3>
              <p className="tiny">
                Permanently delete your account and owned resources.
                Collaborators may lose shared content.
              </p>
              <button
                className="danger-button full"
                onClick={() => setModal("delete-account")}
              >
                Delete Account…
              </button>
            </div>
          )}
        </div>
      )}
      {modal === "document-settings" && active && (
        <>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              void run(async () => {
                const updated = {
                  title: String(data.get("title")),
                  visibility: String(data.get("visibility")),
                };
                if (!demo)
                  await api(`/documents/${active.id}`, "PATCH", updated);
                setActive({ ...active, ...updated });
                if (!demo) await loadDocs();
                closeModal();
                notify("Document settings updated");
              });
            }}
          >
            <label>
              Title
              <input
                name="title"
                defaultValue={active.title}
                required
                maxLength={200}
                disabled={active.role !== "OWNER"}
              />
            </label>
            <label>
              Visibility
              <select
                name="visibility"
                defaultValue={active.visibility ?? "workspace"}
                disabled={active.role !== "OWNER"}
              >
                <option value="workspace">Workspace members</option>
                <option value="private">Private · explicit access only</option>
              </select>
            </label>
            <p className="tiny">
              Explicit document permissions override the workspace role. The
              document owner always retains access.
            </p>
            <button
              className="primary full"
              disabled={active.role !== "OWNER" || busy}
            >
              Save settings
            </button>
          </form>
          <h3>Download document</h3>
          <p className="tiny">
            Exports include the current local edits. Account exports require an
            online access check.
          </p>
          <div className="form-row">
            {["txt", "md", "pdf"].map((format) => (
              <button
                key={format}
                className="secondary"
                disabled={busy || !client?.ready}
                onClick={() =>
                  void run(async () => {
                    const id = active.id;
                    if (!demo) await api(`/documents/${id}`);
                    if (!client || client.documentId !== id)
                      throw Error("Document changed. Please reopen export.");
                    const blob =
                      format === "pdf"
                        ? new Blob(
                            [
                              new Uint8Array(
                                await (
                                  await import("../../utils/pdfExport")
                                ).exportPdf(
                                  client.replica.doc,
                                  active.title,
                                  undefined,
                                  active.title_alignment,
                                ),
                              ),
                            ],
                            { type: "application/pdf" },
                          )
                        : new Blob(
                            [
                              exportDocument(
                                client.replica.doc,
                                active.title,
                                format === "md",
                              ),
                            ],
                            {
                              type:
                                format === "md"
                                  ? "text/markdown;charset=utf-8"
                                  : "text/plain;charset=utf-8",
                            },
                          );
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = safeFilename(active.title) + "." + format;
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                    notify("Document exported");
                  })
                }
              >
                Download as{" "}
                {format === "md" ? "Markdown" : format.toUpperCase()}
              </button>
            ))}
          </div>
          {!demo && active.owner_id === user?.id && (
            <div className="danger-zone">
              <button
                className="text-button danger"
                disabled={busy}
                onClick={() => {
                  if (
                    !window.confirm(
                      "Move this document to Trash? All collaborators lose access and public links are revoked. The owner can restore it.",
                    )
                  )
                    return;
                  void run(async () => {
                    await api(`/documents/${active.id}`, "DELETE");
                    client?.stop();
                    setActive(null);
                    await loadDocs();
                    closeModal();
                    go("home");
                    notify("Document moved to Trash");
                  });
                }}
              >
                Move to Trash…
              </button>
            </div>
          )}
        </>
      )}
      {modal === "notifications" && (
        <div>
          {notifications.length ? (
            notifications.map((n) => (
              <button
                className="notification"
                key={n.id}
                onClick={() => {
                  closeModal();
                  go("document/" + n.document_id);
                }}
              >
                <Avatar name={n.name} />
                <span>
                  <strong>{n.name} mentioned you</strong>
                  <small>{n.body}</small>
                </span>
              </button>
            ))
          ) : (
            <Empty
              title="You’re all caught up"
              detail="When someone mentions you in a comment, you’ll see it here."
            />
          )}
        </div>
      )}
      {modal.startsWith("version:") && preview && (
        <>
          <div className="version-preview">
            <SnapshotView snapshot={preview} />
          </div>
          {active?.role === "OWNER" && (
            <button
              className="primary full"
              disabled={busy || demo}
              onClick={() =>
                void run(async () => {
                  await api(
                    `/documents/${active!.id}/versions/${modal.slice(8)}/restore`,
                    "POST",
                  );
                  closeModal();
                  notify("Version restored as a new document revision");
                })
              }
            >
              Restore this version
            </button>
          )}
          <p className="tiny">
            Restoring creates new operations. Existing comments keep their
            original block anchors; deleted passages remain in history.{" "}
            {demo
              ? "Demo checkpoints can be inspected; restore requires the backend."
              : ""}
          </p>
        </>
      )}
    </Modal>
  );
}
