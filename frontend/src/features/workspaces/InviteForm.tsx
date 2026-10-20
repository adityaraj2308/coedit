import { Link } from "lucide-react";
import { useState } from "react";
import { api } from "../../api";
export default function InviteForm({
  workspace,
  demo,
  onError,
  notify,
}: {
  workspace: string;
  demo: boolean;
  onError: (s: string) => void;
  notify: (s: string) => void;
}) {
  const [link, setLink] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          if (demo)
            throw Error(
              "Team invitations require a server account. Open this demo in another tab to collaborate locally.",
            );
          const data = new FormData(e.currentTarget);
          const result = await api<{ token: string }>(
            `/workspaces/${workspace}/invitations`,
            "POST",
            Object.fromEntries(data),
          );
          setLink(location.origin + "/#invite/" + result.token);
          notify(
            "Invitation created. Share this link with the intended recipient.",
          );
        } catch (e) {
          onError((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <p className="muted">
        Invite someone into your workspace. We’ll create a link for you to send.
      </p>
      <label>
        Email address
        <input
          name="email"
          type="email"
          required
          placeholder="teammate@company.com"
        />
      </label>
      <label>
        Workspace role
        <select name="role">
          <option>EDITOR</option>
          <option>COMMENTER</option>
          <option>VIEWER</option>
        </select>
      </label>
      <button className="primary full" disabled={busy}>
        Create invitation
      </button>
      {link && (
        <div className="copy-result">
          <p>Valid for 7 days. Only this email can accept.</p>
          <input readOnly value={link} aria-label="Invitation URL" />
          <button
            type="button"
            className="secondary"
            onClick={() =>
              void navigator.clipboard
                .writeText(link)
                .then(() => notify("Invitation link copied"))
                .catch(() => onError("Select and copy the link manually."))
            }
          >
            <Link size={15} />
            Copy invitation
          </button>
        </div>
      )}
    </form>
  );
}
