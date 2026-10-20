import { useCallback, useEffect, useState } from "react";
import type { DocumentMeta, User } from "../api";
import type { EditorClient } from "../demo";
import { BrowserDemo } from "../demo";
import { SyncClient } from "../sync";
export function useCollaboration({
  active,
  user,
  demo,
  activeBlock,
  refreshComments,
  setError,
}: {
  active: DocumentMeta | null;
  user: User | null;
  demo: boolean;
  activeBlock: string;
  refreshComments: (id?: string) => Promise<void>;
  setError: (s: string) => void;
}) {
  const [client, setClient] = useState<EditorClient | null>(null),
    [, render] = useState(0);
  const change = useCallback(() => render((n) => n + 1), []);
  useEffect(() => {
    if (!active || (!user && !demo)) return;
    const c: EditorClient = demo
      ? new BrowserDemo(change, () => {})
      : new SyncClient(
          active.id,
          user!.id,
          change,
          () => void refreshComments(active.id),
        );
    setClient(c);
    void c.start();
    if (!demo)
      void refreshComments(active.id).catch((e) => setError(e.message));
    return () => {
      c.stop();
      setClient(null);
    };
  }, [active?.id, demo, user?.id]);

  useEffect(() => {
    if (!client) return;
    // Reflect native network changes through the existing offline/reconnect API.
    const offline = () => client.setOffline(true),
      online = () => client.setOffline(false);
    window.addEventListener("offline", offline);
    window.addEventListener("online", online);
    if (!navigator.onLine) offline();
    const heartbeat = setInterval(() => client.heartbeat(), 10000);
    const warn = (e: BeforeUnloadEvent) => {
      if (client.pending.length) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", online);
      clearInterval(heartbeat);
      window.removeEventListener("beforeunload", warn);
    };
  }, [client, activeBlock]);

  return { client };
}
