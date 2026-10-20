import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import type { DocumentMeta, User, Workspace } from "../types/api";
export function useDocumentLibrary(
  user: User | null,
  demo: boolean,
  run: (f: () => Promise<void>) => Promise<void>,
) {
  // Ignore account fetches completing after a switch into the isolated demo.
  const scope = `${user?.id ?? "guest"}:${demo}`;
  const currentScope = useRef(scope);
  currentScope.current = scope;
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspace, setWorkspace] = useState("");
  const [documents, setDocuments] = useState<DocumentMeta[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [activity, setActivity] = useState<any[]>([]);
  async function loadDocs(ws = workspace) {
    if (demo || !user || currentScope.current !== scope) return [];
    const docs = await api<DocumentMeta[]>(
      "/documents" + (ws ? "?workspace=" + ws : ""),
    );
    if (currentScope.current !== scope) return docs;
    setDocuments(docs);
    if (user)
      localStorage.setItem("coedit-documents:" + user.id, JSON.stringify(docs));
    return docs;
  }
  async function loadWorkspaces() {
    if (demo || !user || currentScope.current !== scope) return [];
    const ws = await api<Workspace[]>("/workspaces");
    if (currentScope.current !== scope) return ws;
    setWorkspaces(ws);
    if (user)
      localStorage.setItem("coedit-workspaces:" + user.id, JSON.stringify(ws));
    if (!workspace && ws.length) setWorkspace(ws[0].id);
    return ws;
  }
  useEffect(() => {
    if (demo || !user) {
      setWorkspaces([]);
      setWorkspace("");
      setMembers([]);
      setActivity([]);
      setDocuments([]);
    }
    if (user && !demo) {
      try {
        setDocuments(
          JSON.parse(
            localStorage.getItem("coedit-documents:" + user.id) ?? "[]",
          ),
        );
        const cached = JSON.parse(
          localStorage.getItem("coedit-workspaces:" + user.id) ?? "[]",
        );
        setWorkspaces(cached);
        if (cached.length && !workspace) setWorkspace(cached[0].id);
      } catch {}
      void run(async () => {
        await loadWorkspaces();
        await loadDocs();
      });
    }
  }, [user, demo]);
  useEffect(() => {
    if (user && workspace && !demo)
      void run(async () => {
        await loadDocs();
        if (currentScope.current !== scope) return;
        const nextMembers = await api<any[]>(
          `/workspaces/${workspace}/members`,
        );
        const nextActivity = await api<any[]>(
          `/workspaces/${workspace}/activity`,
        );
        if (currentScope.current !== scope) return;
        setMembers(nextMembers);
        setActivity(nextActivity);
      });
  }, [workspace, user, demo]);
  return {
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
  };
}
