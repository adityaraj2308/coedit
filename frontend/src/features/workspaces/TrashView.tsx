import { useEffect, useState } from "react";
import { api } from "../../api";
import { Empty } from "../../ui";
type Item = { id: string; title: string; deleted_at: string };
export default function TrashView({
  demo,
  onChanged,
  notify,
}: {
  demo: boolean;
  onChanged: () => Promise<void>;
  notify: (message: string) => void;
}) {
  const [items, setItems] = useState<Item[]>([]),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function refresh() {
    setItems(demo ? [] : await api<Item[]>("/trash"));
  }
  useEffect(() => {
    let alive = true;
    (demo ? Promise.resolve([]) : api<Item[]>("/trash"))
      .then((x) => {
        if (alive) setItems(x);
      })
      .catch((e) => {
        if (alive) setError(e.message);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [demo]);
  async function act(item: Item, permanent: boolean) {
    if (busy) return;
    if (
      permanent &&
      window.prompt(
        `Permanently delete “${item.title}”, including comments and history? Type DELETE.`,
      ) !== "DELETE"
    )
      return;
    setBusy(true);
    setError("");
    try {
      await api(
        `/trash/${item.id}${permanent ? "?confirmation=DELETE" : "/restore"}`,
        permanent ? "DELETE" : "POST",
      );
      await refresh();
      await onChanged();
      notify(
        permanent
          ? "Document permanently deleted"
          : "Document restored. Public links remain revoked.",
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="dashboard">
      <h1>Trash</h1>
      <p className="muted">
        Only documents you own appear here. Restore content, comments and
        history, or permanently delete them. There is no automatic expiration.
      </p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {loading ? (
        <p role="status">Loading Trash…</p>
      ) : items.length ? (
        items.map((i) => (
          <div className="trash-row" key={i.id}>
            <strong>{i.title}</strong>
            <small>{new Date(i.deleted_at).toLocaleDateString()}</small>
            <button
              className="secondary"
              disabled={busy}
              onClick={() => void act(i, false)}
            >
              Restore
            </button>
            <button
              className="text-button danger"
              disabled={busy}
              onClick={() => void act(i, true)}
            >
              Delete forever
            </button>
          </div>
        ))
      ) : (
        <Empty
          title="Trash is empty"
          detail={
            demo
              ? "Trash is available for documents in your account."
              : "Documents you move to Trash will appear here."
          }
        />
      )}
    </div>
  );
}
