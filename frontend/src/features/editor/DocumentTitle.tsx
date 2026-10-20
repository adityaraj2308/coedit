import { AlignLeft, AlignCenter, AlignRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { api, type DocumentMeta } from "../../api";
import {
  mergeTitleAlignment,
  type Alignment,
  type AlignmentMetadata,
} from "../../utils/titleAlignment";

export default function DocumentTitle({
  active,
  setActive,
  editable,
  demo,
  offline,
}: {
  active: DocumentMeta;
  setActive: Dispatch<SetStateAction<DocumentMeta | null>>;
  editable: boolean;
  demo: boolean;
  offline: boolean;
}) {
  const [pending, setPending] = useState<Alignment | null>(null);
  const [error, setError] = useState("");
  const submitting = useRef(false);
  useEffect(() => {
    if (!demo) return;
    const read = () => {
      try {
        const value = localStorage.getItem("coedit-demo-title-alignment");
        if (value === "left" || value === "center" || value === "right")
          setActive((current) =>
            current?.id === active.id
              ? { ...current, title_alignment: value }
              : current,
          );
      } catch {
        setError("Title alignment could not be read from this browser.");
      }
    };
    read();
    window.addEventListener("storage", read);
    return () => window.removeEventListener("storage", read);
  }, [demo, active.id, setActive]);
  async function choose(alignment: Alignment) {
    if (submitting.current) return;
    submitting.current = true;
    setPending(alignment);
    setError("");
    try {
      if (demo) {
        localStorage.setItem("coedit-demo-title-alignment", alignment);
        setActive((current) =>
          current?.id === active.id
            ? { ...current, title_alignment: alignment }
            : current,
        );
      } else {
        const saved = await api<AlignmentMetadata>(
          `/documents/${active.id}/title-alignment`,
          "PUT",
          { alignment },
        );
        setActive((current) => mergeTitleAlignment(current, saved));
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      submitting.current = false;
      setPending(null);
    }
  }
  const selected = pending ?? active.title_alignment ?? "left";
  return (
    <>
      {editable && (
        <div
          className="title-alignment"
          role="group"
          aria-label="Document title alignment"
          aria-busy={pending !== null}
        >
          {(
            [
              ["left", AlignLeft],
              ["center", AlignCenter],
              ["right", AlignRight],
            ] as const
          ).map(([value, Icon]) => (
            <button
              key={value}
              type="button"
              className="icon"
              aria-label={`Align title ${value}`}
              title={`Align title ${value}`}
              aria-pressed={selected === value}
              disabled={pending !== null || (!demo && offline)}
              onClick={() => void choose(value)}
            >
              <Icon size={16} />
            </button>
          ))}
          {pending && (
            <span className="tiny" role="status">
              Saving title alignment…
            </span>
          )}
          {!demo && offline && (
            <span className="tiny">Reconnect to change title alignment.</span>
          )}
        </div>
      )}
      {error && (
        <p className="form-error" role="alert">
          Title alignment was not saved: {error}
        </p>
      )}
      <h1 style={{ textAlign: selected }}>{active.title}</h1>
    </>
  );
}
