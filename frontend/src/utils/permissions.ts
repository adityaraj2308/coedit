import type { DocumentMeta } from "../types/api";
/** UI affordances only. The backend remains the authorization boundary. */
export function documentPermissions(active: DocumentMeta | null) {
  return {
    editable: active && ["OWNER", "EDITOR"].includes(active.role),
    canComment: !!active && active.role !== "VIEWER",
  };
}
