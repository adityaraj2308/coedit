import {
  ChevronRight,
  FileText,
  Layers,
  Moon,
  Plus,
  Search,
  Settings,
  Users,
} from "lucide-react";
import { useEffect, useState, useRef } from "react";
import type { DocumentMeta } from "../api";
import { api } from "../api";
export default function CommandPalette({
  documents,
  demo,
  workspace,
  onOpen,
  onAction,
}: {
  documents: DocumentMeta[];
  demo: boolean;
  workspace: string;
  onOpen: (d: DocumentMeta) => void;
  onAction: (s: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(false);
  const [q, setQ] = useState(""),
    [results, setResults] = useState(documents),
    [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    setError("");
    setLoading(true);
    setResults([]);
    const timer = setTimeout(() => {
      if (demo) {
        setResults(
          documents.filter((d) =>
            d.title.toLowerCase().includes(q.toLowerCase()),
          ),
        );
        setLoading(false);
        return;
      }
      api<DocumentMeta[]>(
        "/documents?q=" +
          encodeURIComponent(q) +
          (workspace ? "&workspace=" + workspace : ""),
      )
        .then((d) => {
          if (!cancelled) setResults(d);
        })
        .catch((e) => {
          if (!cancelled) setError(e.message);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [q, workspace, demo, documents]);
  return (
    <div
      className="command-palette"
      ref={ref}
      onKeyDown={(e) => {
        if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
        const buttons = [
          ...ref.current!.querySelectorAll<HTMLButtonElement>(
            "button:not(:disabled)",
          ),
        ];
        if (!buttons.length) return;
        e.preventDefault();
        const index = buttons.indexOf(
          document.activeElement as HTMLButtonElement,
        );
        buttons[
          (index + (e.key === "ArrowDown" ? 1 : -1) + buttons.length) %
            buttons.length
        ]?.focus();
      }}
    >
      <label className="command-input">
        <Search size={20} />
        <input
          autoFocus
          aria-label="Search documents and actions"
          placeholder="Search titles, content, or actions…"
          value={q}
          maxLength={200}
          onChange={(e) => setQ(e.target.value)}
        />
        <kbd>ESC</kbd>
      </label>
      {error && <p className="form-error">{error}</p>}
      <div className="menu-label">DOCUMENTS</div>
      {loading && (
        <p className="muted" role="status">
          Searching…
        </p>
      )}
      {!loading && !results.length && !error && (
        <p role="status" className="muted">
          No matching documents. Try a different title or phrase.
        </p>
      )}
      {!loading && results.length === 100 && (
        <p className="tiny">
          Showing the first 100 matches. Refine your search to find more.
        </p>
      )}
      {results.map((d) => (
        <button key={d.id} onClick={() => onOpen(d)}>
          <FileText size={17} />
          <span>{d.title}</span>
          <ChevronRight size={14} />
        </button>
      ))}
      <div className="menu-label">QUICK ACTIONS</div>
      {[
        { id: "new-document", name: "Create document", icon: Plus },
        { id: "workspace-switch", name: "Switch workspace", icon: Layers },
        { id: "theme", name: "Toggle appearance", icon: Moon },
        { id: "invite", name: "Invite teammate", icon: Users },
        { id: "settings", name: "Open settings", icon: Settings },
      ]
        .filter((a) => !q || a.name.toLowerCase().includes(q.toLowerCase()))
        .map((a) => (
          <button key={a.id} onClick={() => onAction(a.id)}>
            <a.icon size={17} />
            {a.name}
          </button>
        ))}
    </div>
  );
}
