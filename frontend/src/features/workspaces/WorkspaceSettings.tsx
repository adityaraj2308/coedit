import { useEffect, useState } from "react";
import { api, type Workspace } from "../../api";
import { Avatar } from "../../ui";
type Member = { id: string; name: string; email: string; role: string };
type Invite = { email: string; role: string; expires_at: string };
export default function WorkspaceSettings({
  workspace,
  userId,
  onChanged,
  onError,
  notify,
}: {
  workspace: Workspace;
  userId: string;
  onChanged: () => Promise<void>;
  onError: (s: string) => void;
  notify: (s: string) => void;
}) {
  const [members, setMembers] = useState<Member[]>([]),
    [invitations, setInvitations] = useState<Invite[]>([]),
    [busy, setBusy] = useState(false),
    [confirm, setConfirm] = useState("");
  const owner = workspace.role === "OWNER";
  async function refresh() {
    setMembers(await api(`/workspaces/${workspace.id}/members`));
    if (owner)
      setInvitations(await api(`/workspaces/${workspace.id}/invitations`));
  }
  useEffect(() => {
    void refresh().catch((e) => onError(e.message));
  }, [workspace.id]);
  async function act(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try {
      await action();
      setConfirm("");
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="workspace-settings">
      {owner && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const name = new FormData(form).get("name");
            void act(async () => {
              await api(`/workspaces/${workspace.id}`, "PATCH", { name });
              await onChanged();
              form.dispatchEvent(
                new Event("coedit-form-saved", { bubbles: true }),
              );
              notify("Workspace renamed");
            });
          }}
        >
          <label>
            Workspace name
            <input
              name="name"
              required
              maxLength={120}
              defaultValue={workspace.name}
            />
          </label>
          <button className="secondary" disabled={busy}>
            Save name
          </button>
        </form>
      )}
      <h3>Members</h3>
      <p className="tiny">
        Owners retain control. Members who own documents cannot be removed.
        Removing a member also removes explicit access in this workspace.
      </p>
      {members.map((m) => (
        <div className="permission-row" key={m.id}>
          <Avatar name={m.name} />
          <span>
            {m.name}
            <small>
              {m.email} · {m.role.toLowerCase()}
            </small>
          </span>
          {m.role !== "OWNER" && (owner || m.id === userId) && (
            <button
              className="text-button danger"
              onClick={() => setConfirm(m.id)}
            >
              {m.id === userId ? "Leave" : "Remove"}
            </button>
          )}
        </div>
      ))}
      {owner && (
        <>
          <h3>Pending invitations</h3>
          {invitations.length ? (
            invitations.map((i) => (
              <div className="permission-row" key={i.email}>
                <span>
                  {i.email}
                  <small>
                    {i.role.toLowerCase()} · expires{" "}
                    {new Date(i.expires_at).toLocaleDateString()}
                  </small>
                </span>
                <button
                  className="text-button"
                  disabled={busy}
                  onClick={() =>
                    void act(async () => {
                      await api(
                        `/workspaces/${workspace.id}/invitations?email=${encodeURIComponent(i.email)}`,
                        "DELETE",
                      );
                      await refresh();
                      notify("Invitation revoked");
                    })
                  }
                >
                  Revoke
                </button>
              </div>
            ))
          ) : (
            <p className="muted">No pending invitations.</p>
          )}
          <button
            className="text-button danger"
            onClick={() => setConfirm("delete")}
          >
            Delete workspace…
          </button>
        </>
      )}
      {confirm && (
        <div
          className="auth-feedback"
          role="group"
          aria-label="Confirm workspace action"
        >
          <p>
            {confirm === "delete"
              ? "Permanently delete this workspace and all its documents, comments and history? This cannot be undone."
              : "Remove this member’s workspace and explicit document access? Existing local copies cannot be remotely erased."}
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
              onClick={() =>
                void act(async () => {
                  await api(
                    `/workspaces/${workspace.id}${confirm === "delete" ? "" : `/members/${confirm}`}`,
                    "DELETE",
                  );
                  await onChanged();
                  notify(
                    confirm === "delete"
                      ? "Workspace deleted"
                      : "Membership removed",
                  );
                  if (confirm !== "delete" && confirm !== userId)
                    await refresh();
                })
              }
            >
              Confirm {confirm === "delete" ? "deletion" : "removal"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
