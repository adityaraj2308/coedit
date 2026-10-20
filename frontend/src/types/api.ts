export type User = { id: string; name: string; email?: string };
export type Workspace = { id: string; name: string; role: string };
export type DocumentMeta = {
  id: string;
  title: string;
  title_alignment?: "left" | "center" | "right";
  title_alignment_version?: number;
  workspace_id: string;
  owner_id?: string;
  role: string;
  visibility?: string;
  favorite?: boolean;
  updated_at?: string;
  opened_at?: string;
  workspace_name?: string;
};
