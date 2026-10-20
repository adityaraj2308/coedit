import { FileText, Globe, Link } from "lucide-react";
import { useEffect, useState } from "react";
import type { DocumentMeta } from "../../api";
import { api } from "../../api";
import InviteForm from "../workspaces/InviteForm";
import { Avatar } from "../../ui";
export default function ShareForm({
  doc,
  members,
  demo,
  notify,
  onError,
  canInvite = false,
}: {
  canInvite?: boolean;
  doc: DocumentMeta;
  members: any[];
  demo: boolean;
  notify: (s: string) => void;
  onError: (s: string) => void;
}) {
  const [activeLinks, setActiveLinks] = useState(0),
    [confirm, setConfirm] = useState("");
  const [link, setLink] = useState(""),
    [busy, setBusy] = useState(false),
    [permissions, setPermissions] = useState<any[]>([]);
  useEffect(() => {
    if (!demo && doc.role === "OWNER")
      api<{ active: number }>(`/documents/${doc.id}/shares`)
        .then((r) => setActiveLinks(r.active))
        .catch((e) => onError(e.message));
    if (!demo && doc.role === "OWNER")
      api<any[]>(`/documents/${doc.id}/permissions`)
        .then(setPermissions)
        .catch((e) => onError(e.message));
  }, []);
  return (
    <div className="share-form">
      <div className="share-summary">
        <span className="file-symbol">
          <FileText size={22} />
        </span>
        <div>
          <strong>{doc.title}</strong>
          <p>
            {doc.visibility === "private"
              ? "Private document"
              : "Available to workspace members"}
          </p>
        </div>
      </div>
      {doc.role === "OWNER" ? (
        <>
          {canInvite && !demo && (
            <details>
              <summary>Invite a teammate by email</summary>
              <InviteForm
                workspace={doc.workspace_id}
                demo={false}
                notify={notify}
                onError={onError}
              />
              <p className="tiny">
                Invitations grant workspace access. Private documents also need
                explicit access after the teammate joins.
              </p>
            </details>
          )}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                if (demo)
                  throw Error("Document permissions require a server account.");
                const data = new FormData(e.currentTarget);
                await api(
                  `/documents/${doc.id}/permissions`,
                  "PUT",
                  Object.fromEntries(data),
                );
                setPermissions(await api(`/documents/${doc.id}/permissions`));
                notify("Access updated");
              } catch (e) {
                onError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <label>
              Give a workspace member document access
              <select name="userId" required>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} · {m.email}
                  </option>
                ))}
              </select>
            </label>
            <div className="form-row">
              <select name="role" aria-label="Document role">
                <option>EDITOR</option>
                <option>COMMENTER</option>
                <option>VIEWER</option>
              </select>
              <button className="secondary" disabled={busy}>
                Update access
              </button>
            </div>
          </form>
          {permissions.map((p) => (
            <div className="permission-row" key={p.user_id}>
              <Avatar name={p.name} />
              <span>
                {p.name}
                <small>{p.role.toLowerCase()}</small>
              </span>
              <button
                className="text-button"
                onClick={() => setConfirm(p.user_id)}
              >
                Remove
              </button>
            </div>
          ))}
          <div className="share-link-section">
            <Globe size={18} />
            <div>
              <strong>Public read-only link</strong>
              <p>
                {activeLinks
                  ? `${activeLinks} active public link(s).`
                  : "No active public links."}{" "}
                Anyone with a link can read for 7 days.
              </p>
            </div>
          </div>
          <button
            className="primary full"
            onClick={async () => {
              try {
                if (demo) {
                  setLink(location.origin + "/#demo");
                  notify("This opens the local browser demo");
                  return;
                }
                const result = await api<{ token: string }>(
                  `/documents/${doc.id}/shares`,
                  "POST",
                );
                setLink(location.origin + "/#share/" + result.token);
                setActiveLinks((n) => n + 1);
                notify("Read-only link created");
              } catch (e) {
                onError((e as Error).message);
              }
            }}
          >
            Create read-only link
          </button>
          {link && (
            <div className="copy-result">
              <input readOnly value={link} aria-label="Share URL" />
              <button
                className="secondary"
                onClick={() =>
                  void navigator.clipboard
                    .writeText(link)
                    .then(() => notify("Link copied"))
                    .catch(() => onError("Select and copy the link manually."))
                }
              >
                <Link size={15} />
                Copy link
              </button>
            </div>
          )}
          <button
            className="text-button danger"
            onClick={() => setConfirm("links")}
          >
            Revoke all public links
          </button>
          {confirm && (
            <div
              className="auth-feedback"
              role="group"
              aria-label="Confirm access removal"
            >
              <p>
                {confirm === "links"
                  ? "Revoke every public link for this document?"
                  : "Remove explicit access? Workspace membership may still grant access to workspace-visible documents."}
              </p>
              <div className="form-row">
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => setConfirm("")}
                >
                  Cancel
                </button>
                <button
                  className="primary"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      if (demo) throw Error("Demo has no server permissions.");
                      await api(
                        `/documents/${doc.id}/${confirm === "links" ? "shares" : `permissions/${confirm}`}`,
                        "DELETE",
                      );
                      if (confirm === "links") {
                        setLink("");
                        setActiveLinks(0);
                      } else
                        setPermissions((p) =>
                          p.filter((x) => x.user_id !== confirm),
                        );
                      setConfirm("");
                      notify(
                        confirm === "links"
                          ? "Public links revoked"
                          : "Explicit document access removed",
                      );
                    } catch (e) {
                      onError((e as Error).message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Confirm removal
                </button>
              </div>
            </div>
          )}
        </>
      ) : (
        <p className="muted">
          Only the document owner can change access or create public links.
        </p>
      )}
    </div>
  );
}
