import { useCallback, useEffect, useState } from "react";
import type { Snapshot } from "../crdt";
export function useUiState() {
  const [modalStack, setModalStack] = useState<string[]>([]);
  const modal = modalStack.at(-1) ?? "";
  const setModal = (next: string) =>
    setModalStack((stack) =>
      next ? (stack.at(-1) === next ? stack : [...stack, next]) : [],
    );
  const backModal = () => {
    setModalStack((stack) => stack.slice(0, -1));
    setError("");
  };
  const canGoBack = modalStack.length > 1;
  const [panel, setPanel] = useState("");
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [theme, setTheme] = useState(
    localStorage.getItem("coedit-theme") ?? "light",
  );
  const [sidebar, setSidebar] = useState(false);
  const [activeBlock, setActiveBlock] = useState("");
  const [preview, setPreview] = useState<Snapshot | null>(null);
  const closeModal = useCallback(() => {
    setModalStack([]);
    setError("");
    setPreview(null);
  }, []);
  function notify(text: string) {
    setToast(text);
    setTimeout(() => setToast(""), 4000);
  }
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("coedit-theme", theme);
  }, [theme]);
  return {
    modal,
    setModal,
    backModal,
    canGoBack,
    panel,
    setPanel,
    toast,
    setToast,
    error,
    setError,
    busy,
    setBusy,
    query,
    setQuery,
    theme,
    setTheme,
    sidebar,
    setSidebar,
    activeBlock,
    setActiveBlock,
    preview,
    setPreview,
    closeModal,
    notify,
    run,
  };
}
