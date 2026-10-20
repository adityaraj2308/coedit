import type { Op, Snapshot } from "./crdt";
export type LocalState = { snapshot: Snapshot; pending: Op[]; cursor: number };
let database: Promise<IDBDatabase> | undefined;
function db() {
  return (database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open("coedit-offline-v2", 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore("documents");
      r.result.createObjectStore("outbox");
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  }));
}
export async function readLocal(key: string): Promise<LocalState | undefined> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(["documents", "outbox"]);
    let state: LocalState | undefined;
    const pending: Op[] = [];
    const r = tx.objectStore("documents").get(key);
    r.onsuccess = () => {
      state = r.result;
    };
    const scan = tx
      .objectStore("outbox")
      .openCursor(IDBKeyRange.bound(key + "|", key + "|\uffff"));
    scan.onsuccess = () => {
      const cursor = scan.result;
      if (cursor) {
        pending.push(cursor.value);
        cursor.continue();
      }
    };
    tx.oncomplete = () => resolve(state ? { ...state, pending } : undefined);
    tx.onerror = () => reject(tx.error);
  });
}
/** Additive outbox updates prevent one tab from replacing another tab's edits. */
export async function saveLocal(
  key: string,
  state: LocalState,
  acknowledged: string[] = [],
) {
  const d = await db();
  await new Promise<void>((resolve, reject) => {
    const tx = d.transaction(["documents", "outbox"], "readwrite");
    const documents = tx.objectStore("documents");
    const previous = documents.get(key);
    previous.onsuccess = () => {
      if (!previous.result || previous.result.cursor <= state.cursor)
        documents.put({ snapshot: state.snapshot, cursor: state.cursor }, key);
    };
    const outbox = tx.objectStore("outbox");
    for (const op of state.pending) outbox.put(op, key + "|" + op.id);
    for (const id of acknowledged) outbox.delete(key + "|" + id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
