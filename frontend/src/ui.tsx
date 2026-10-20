import { Check, Layers, X } from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useRef } from "react";
export function Brand() {
  return (
    <span className="brand">
      <span className="brand-mark">
        <Layers size={19} />
      </span>
      coedit<span className="brand-dot">.</span>
    </span>
  );
}
export function Avatar({
  name,
  size = "small",
}: {
  name: string;
  size?: string;
}) {
  const colors = ["#5b62b9", "#327b71", "#a26743", "#9366a3"];
  let n = 0;
  for (const c of name) n += c.charCodeAt(0);
  return (
    <span
      className={`avatar ${size}`}
      style={{ background: colors[n % colors.length] }}
      title={name}
    >
      {name
        .split(" ")
        .map((s) => s[0])
        .slice(0, 2)
        .join("")}
    </span>
  );
}
export function Modal({
  title,
  children,
  onClose,
  wide = false,
  onBack,
  busy = false,
  dismissible = true,
  backInHeader = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
  onBack?: () => void;
  busy?: boolean;
  dismissible?: boolean;
  backInHeader?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const dirty = useRef(false);
  const blocked = useRef(busy);
  blocked.current = busy;
  const canDismiss = useRef(dismissible);
  canDismiss.current = dismissible;
  const leave = (action: () => void) => {
    if (blocked.current || ref.current?.querySelector('form[aria-busy="true"]'))
      return;
    if (
      !dirty.current ||
      window.confirm("Discard unsaved form changes? Saved changes are kept.")
    ) {
      dirty.current = false;
      action();
    }
  };
  const close = useRef(() => leave(onClose));
  close.current = () => leave(onClose);
  useEffect(() => {
    dirty.current = false;
    ref.current
      ?.querySelector<HTMLElement>("input,button,select,textarea")
      ?.focus();
  }, [title]);
  useEffect(() => {
    const onHash = (e: HashChangeEvent) => {
      if (
        blocked.current ||
        ref.current?.querySelector('form[aria-busy="true"]')
      ) {
        e.stopImmediatePropagation();
        history.pushState(null, "", e.oldURL);
        return;
      }
      if (
        dirty.current &&
        !window.confirm("Discard unsaved form changes and navigate away?")
      ) {
        e.stopImmediatePropagation();
        history.pushState(null, "", e.oldURL);
        return;
      }
      dirty.current = false;
      onClose();
    };
    window.addEventListener("hashchange", onHash, true);
    return () => window.removeEventListener("hashchange", onHash, true);
  }, []);
  useEffect(() => {
    const guard = (e: BeforeUnloadEvent) => {
      if (dirty.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, []);
  useEffect(() => {
    const node = ref.current;
    const saved = () => {
      dirty.current = false;
    };
    node?.addEventListener("coedit-form-saved", saved);
    return () => node?.removeEventListener("coedit-form-saved", saved);
  }, []);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    const first = ref.current?.querySelector<HTMLElement>(
      "input,button,select,textarea",
    );
    first?.focus();
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape" && canDismiss.current) close.current();
      if (e.key === "Tab") {
        const items = [
          ...ref.current!.querySelectorAll<HTMLElement>(
            'button,input,select,textarea,a[href],[tabindex="0"]',
          ),
        ].filter((x) => !x.hasAttribute("disabled"));
        const first = items[0],
          last = items.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", handler);
    return () => {
      document.removeEventListener("keydown", handler);
      previous?.focus();
    };
  }, []);
  return (
    <div
      className="overlay"
      onMouseDown={(e) =>
        dismissible && e.target === e.currentTarget && close.current()
      }
    >
      <div
        className={`modal ${wide ? "wide" : ""}`}
        ref={ref}
        onChangeCapture={(e) => {
          if ((e.target as HTMLElement).closest("form")) dirty.current = true;
        }}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="modal-head">
          {backInHeader ? (
            <div className="modal-heading-stack">
              {onBack && (
                <button
                  className="text-button"
                  disabled={busy}
                  onClick={() => leave(onBack)}
                >
                  ← Back
                </button>
              )}
              <h2>{title}</h2>
            </div>
          ) : (
            <h2>{title}</h2>
          )}
          <button
            className="icon"
            onClick={() => close.current()}
            disabled={busy}
            aria-label="Close dialog"
          >
            <X size={20} />
          </button>
        </div>
        {onBack && !backInHeader && (
          <button
            className="text-button modal-back"
            disabled={busy}
            onClick={() => leave(onBack)}
          >
            ← Back
          </button>
        )}
        {children}
      </div>
    </div>
  );
}
export function Toast({ message }: { message: string }) {
  return message ? (
    <div className="toast" role="status">
      <Check size={16} />
      {message}
    </div>
  ) : null;
}
export function Empty({
  title,
  detail,
  children,
}: {
  title: string;
  detail: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      <Layers size={30} />
      <h2>{title}</h2>
      <p>{detail}</p>
      {children}
    </div>
  );
}
