import { mergeTitleAlignment } from "../utils/titleAlignment";
import { useEffect, useState } from "react";
import type { DocumentMeta, User } from "../api";
import { api, ApiError } from "../api";
import { demoMeta } from "../features/editor/demoMeta";
import { documentPermissions } from "../utils/permissions";
import { useCollaboration } from "./useCollaboration";
import { useDocumentLibrary } from "./useDocumentLibrary";
import { useUiState } from "./useUiState";
export function useAppModel() {
  const {
    modal,
    setModal,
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
    backModal,
    canGoBack,
    notify,
    run,
  } = useUiState();
  const [route, setRoute] = useState(location.hash.slice(1) || "landing");
  const [user, setUser] = useState<User | null>(() => {
      try {
        return JSON.parse(localStorage.getItem("coedit-account") ?? "null");
      } catch {
        return null;
      }
    }),
    [active, setActive] = useState<DocumentMeta | null>(null),
    [filter, setFilter] = useState("home");

  const [comments, setComments] = useState<any[]>([]),
    [versions, setVersions] = useState<any[]>([]),
    [notifications, setNotifications] = useState<any[]>([]),
    [publicDoc, setPublicDoc] = useState<any>(null);
  const demo = route === "demo";
  const {
    workspaces,
    setWorkspaces,
    workspace,
    setWorkspace,
    documents,
    setDocuments,
    members,
    setMembers,
    activity,
    setActivity,
    loadDocs,
    loadWorkspaces,
  } = useDocumentLibrary(user, demo, run);
  const { client } = useCollaboration({
    active,
    user,
    demo,
    activeBlock,
    refreshComments,
    setError,
  });

  function go(path: string) {
    location.hash = path;
    setRoute(path);
  }

  useEffect(() => {
    const hash = () => setRoute(location.hash.slice(1) || "landing");
    window.addEventListener("hashchange", hash);
    api<User>("/auth/me")
      .then((u) => {
        setUser(u);
        localStorage.setItem("coedit-account", JSON.stringify(u));
        if (!location.hash || location.hash === "#landing") go("home");
      })
      .catch((e) => {
        if (e instanceof ApiError && e.status === 401) {
          setUser(null);
          localStorage.removeItem("coedit-account");
        }
      });
    return () => window.removeEventListener("hashchange", hash);
  }, []);

  useEffect(() => {
    if (demo) return;
    const expire = () => {
      client?.stop();
      setUser(null);
      setActive(null);
      closeModal();
      localStorage.removeItem("coedit-account");
      notify(
        "Your session has ended. Please log in again. Pending edits remain saved on this device.",
      );
      if (!location.hash.startsWith("#share/")) go("login");
    };
    const storage = (e: StorageEvent) => {
      if (e.key === "coedit-account" && e.newValue !== e.oldValue) {
        client?.stop();
        setActive(null);
        setUser(null);
        closeModal();
        go("login");
      }
    };
    const validate = () => {
      if (!user || !navigator.onLine) return;
      void api<User>("/auth/me").catch((e) => {
        if (e instanceof ApiError && e.status === 401) expire();
      });
    };
    window.addEventListener("coedit-session-expired", expire);
    window.addEventListener("storage", storage);
    window.addEventListener("focus", validate);
    const timer = setInterval(validate, 30000);
    return () => {
      window.removeEventListener("coedit-session-expired", expire);
      window.removeEventListener("storage", storage);
      window.removeEventListener("focus", validate);
      clearInterval(timer);
    };
  }, [demo, user?.id, client]);

  useEffect(() => {
    if (route.startsWith("share/"))
      void run(async () =>
        setPublicDoc(await api("/public/" + route.slice(6))),
      );
    if (route.startsWith("invite/") && user)
      void run(async () => {
        await api("/invitations/" + route.slice(7) + "/accept", "POST");
        notify("You joined the workspace");
        go("home");
        await loadWorkspaces();
      });
  }, [route, user]);
  useEffect(() => {
    if (demo) {
      setActive(demoMeta);
      setDocuments([demoMeta]);
      setComments([
        {
          id: "demo-comment",
          name: "Rahul",
          body: "This is the principle I would like us to keep coming back to.",
          block_id: "1@seed",
          resolved: false,
          created_at: new Date().toISOString(),
        },
      ]);
      setVersions([]);
    } else if (route.startsWith("document/") && user) {
      let cancelled = false;
      setActive(null);
      setActiveBlock("");
      setComments([]);
      setVersions([]);
      void run(async () => {
        let meta: DocumentMeta;
        try {
          meta = await api<DocumentMeta>("/documents/" + route.slice(9));
        } catch (e) {
          if (e instanceof ApiError) throw e;
          const cached: DocumentMeta[] = JSON.parse(
            localStorage.getItem("coedit-documents:" + user.id) ?? "[]",
          );
          const found = cached.find((d) => d.id === route.slice(9));
          if (!found) throw e;
          meta = found;
        }
        if (cancelled) return;
        setActive(meta);
        setWorkspace(meta.workspace_id);
      });
      return () => {
        cancelled = true;
      };
    } else if (!route.startsWith("document/")) setActive(null);
  }, [route, user]);
  useEffect(() => {
    if (demo || !user || !active) return;
    try {
      const key = "coedit-documents:" + user.id;
      const cached: DocumentMeta[] = JSON.parse(
        localStorage.getItem(key) ?? "[]",
      );
      const index = cached.findIndex((d) => d.id === active.id);
      if (index >= 0)
        cached[index] = mergeTitleAlignment(cached[index], active)!;
      else cached.push(active);
      localStorage.setItem(key, JSON.stringify(cached));
    } catch {
      /* Existing editor storage feedback owns unavailable local storage. */
    }
  }, [
    demo,
    user?.id,
    active?.id,
    active?.title_alignment,
    active?.title_alignment_version,
  ]);
  useEffect(() => {
    if (demo || !user || !active || !client) return;
    let cancelled = false,
      checking = false;
    const check = async () => {
      if (checking || !navigator.onLine) return;
      checking = true;
      try {
        const meta = await api<DocumentMeta>(`/documents/${active.id}`);
        if (!cancelled)
          setActive((current) =>
            current?.id === meta.id
              ? mergeTitleAlignment({ ...current, role: meta.role }, meta)
              : current,
          );
      } catch (e) {
        if (
          !cancelled &&
          e instanceof ApiError &&
          [403, 404].includes(e.status)
        ) {
          client.stop();
          setActive(null);
          setPanel("");
          closeModal();
          go("home");
          notify(
            "This document was removed or your access changed. Pending edits remain on this device.",
          );
          void loadDocs();
        }
      } finally {
        checking = false;
      }
    };
    void check();
    // Shared title metadata uses REST polling; text synchronization remains unchanged.
    const timer = setInterval(() => void check(), 2000);
    window.addEventListener("focus", check);
    window.addEventListener("online", check);
    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener("focus", check);
      window.removeEventListener("online", check);
    };
  }, [active?.id, user?.id, demo, client, client?.status]);

  async function refreshComments(id = active?.id) {
    if (id && id !== "demo")
      setComments(await api(`/documents/${id}/comments`));
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setModal("command");
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (active) void checkpoint();
      }
      if (e.key === "Escape") {
        setPanel("");
        setSidebar(false);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [active, client]);
  async function checkpoint() {
    if (!active) return;
    if (demo) {
      const version = {
        id: crypto.randomUUID(),
        summary: "Manual checkpoint",
        created_at: new Date().toISOString(),
        name: "You",
        snapshot: client!.replica.doc.snapshot(),
      };
      setVersions((v) => [version, ...v]);
      notify("Demo checkpoint saved for this session");
      return;
    }
    await run(async () => {
      if (client?.pending.length)
        throw Error(
          "Wait for pending edits to sync before creating a checkpoint.",
        );
      await api(`/documents/${active.id}/versions`, "POST", {
        summary: "Manual checkpoint",
      });
      notify("Checkpoint created");
      if (panel === "history")
        setVersions(await api(`/documents/${active.id}/versions`));
    });
  }
  async function showPanel(which: string) {
    setPanel(panel === which ? "" : which);
    if (which === "history" && active && !demo)
      await run(async () =>
        setVersions(await api(`/documents/${active.id}/versions`)),
      );
    if (which === "comments") await run(async () => refreshComments());
  }
  async function openDocument(d: DocumentMeta) {
    setPanel("");
    setPreview(null);
    setSidebar(false);
    if (d.id === "demo") setActive(demoMeta);
    go(d.id === "demo" ? "demo" : "document/" + d.id);
  }
  async function favorite(d: DocumentMeta) {
    if (!demo)
      await api(`/documents/${d.id}/favorite`, d.favorite ? "DELETE" : "PUT");
    setDocuments((ds) =>
      ds.map((x) => (x.id === d.id ? { ...x, favorite: !d.favorite } : x)),
    );
    if (active?.id === d.id) setActive({ ...active, favorite: !d.favorite });
  }
  const currentWorkspace = workspaces.find((w) => w.id === workspace);
  const { editable, canComment } = documentPermissions(active);
  const visibleDocs = documents.filter(
    (d) =>
      (filter !== "favorites" || d.favorite) &&
      (filter !== "shared" || d.role !== "OWNER") &&
      d.title.toLowerCase().includes(query.toLowerCase()),
  );

  return {
    route,
    user,
    setUser,
    workspaces,
    setWorkspaces,
    workspace,
    setWorkspace,
    documents,
    setDocuments,
    active,
    setActive,
    filter,
    setFilter,
    client,
    modal,
    setModal,
    panel,
    setPanel,
    toast,
    error,
    setError,
    busy,
    query,
    setQuery,
    theme,
    setTheme,
    sidebar,
    setSidebar,
    activeBlock,
    setActiveBlock,
    comments,
    setComments,
    versions,
    setVersions,
    members,
    activity,
    notifications,
    setNotifications,
    preview,
    setPreview,
    publicDoc,
    demo,
    closeModal,
    backModal,
    canGoBack,
    go,
    notify,
    run,
    loadDocs,
    refreshComments,
    checkpoint,
    showPanel,
    openDocument,
    favorite,
    currentWorkspace,
    editable,
    canComment,
    visibleDocs,
  };
}
export type AppModel = ReturnType<typeof useAppModel>;
