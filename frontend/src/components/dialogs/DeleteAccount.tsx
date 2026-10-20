import { useState } from "react";
import { api } from "../../api";
export default function DeleteAccount({
  onDeleted,
  onCancel,
}: {
  onDeleted: () => void;
  onCancel?: () => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [password, setPassword] = useState(""),
    [confirmation, setConfirmation] = useState("");
  return (
    <form
      aria-busy={busy}
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const data = new FormData(e.currentTarget);
        setBusy(true);
        setError("");
        try {
          await api("/account", "DELETE", {
            password: String(data.get("password")),
            confirmation: String(data.get("confirmation")),
          });
          onDeleted();
        } catch (e) {
          setError((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <p>
        Your login and profile will be removed and all sessions revoked.
        Comments and editing history in other people’s documents remain
        attributed to “Deleted account”. Unsynced edits will no longer upload.
        Local copies already stored on devices cannot be remotely erased.
      </p>
      <p>
        Your owned documents, including Trash, and owned workspaces will be
        permanently deleted. Collaborators will lose access to that content.
        Workspaces containing documents independently owned by other people
        block the entire deletion until those owners remove their documents.
        Nothing is partially deleted. This action cannot be undone.
      </p>
      <label>
        Current password
        <input
          name="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          type="password"
          autoComplete="current-password"
          required
          maxLength={72}
          disabled={busy}
        />
      </label>
      <label>
        Type DELETE to confirm
        <input
          name="confirmation"
          value={confirmation}
          onChange={(e) => setConfirmation(e.target.value)}
          autoComplete="off"
          pattern="DELETE"
          required
          disabled={busy}
        />
      </label>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="form-row deletion-actions">
        <button
          type="button"
          className="secondary"
          disabled={busy}
          onClick={onCancel}
        >
          Cancel
        </button>
        <button
          className="danger-button"
          disabled={busy || !password || confirmation !== "DELETE"}
        >
          {busy ? "Deleting account…" : "Permanently delete account"}
        </button>
      </div>
    </form>
  );
}
