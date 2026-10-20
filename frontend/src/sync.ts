import type { Op, Snapshot } from "./crdt.ts";
import { CRDTDocument, Replica } from "./crdt.ts";
import { readLocal, saveLocal } from "./storage.ts";
export type Presence = {
  session: string;
  userId: string;
  name: string;
  block: string;
  anchor: string;
  focus: string;
  expiresAt: number;
};
export type SyncResponse = {
  snapshot?: Snapshot;
  operations: { seq: number; operation: Op }[];
  cursor: number;
  head: number;
  more: boolean;
};
/** A session owns its replica ID. Persisted pending operations retain their original IDs. */
export class SyncClient {
  private io: { read: typeof readLocal; save: typeof saveLocal };
  private lastCursor = { block: "", anchor: "0@root", focus: "0@root" };
  private presenceSent = 0;
  replica = new Replica(crypto.randomUUID());
  pending: Op[] = [];
  cursor = 0;
  presence = new Map<string, Presence>();
  status = "Connecting";
  error = "";
  offline = false;
  ready = false;
  private socket?: WebSocket;
  private timer?: ReturnType<typeof setInterval>;
  private retry?: ReturnType<typeof setTimeout>;
  private closed = false;
  private attempts = 0;
  private storageChain = Promise.resolve();
  private incomingChain = Promise.resolve();
  private sending = false;
  private requested = false;
  private blocked = false;
  private responseDeadline = 0;
  private key: string;
  documentId: string;
  userId: string;
  onChange: () => void;
  onComment: () => void;
  constructor(
    documentId: string,
    userId: string,
    onChange: () => void,
    onComment: () => void,
    io = { read: readLocal, save: saveLocal },
  ) {
    this.io = io;
    this.documentId = documentId;
    this.userId = userId;
    this.onChange = onChange;
    this.onComment = onComment;
    this.key = `${userId}:${documentId}`;
  }
  async start() {
    try {
      const saved = await this.io.read(this.key);
      if (saved) {
        this.replica.doc = new CRDTDocument(saved.snapshot);
        this.pending = saved.pending;
        this.replica.doc.applyAll(this.pending);
        this.cursor = saved.cursor;
      }
    } catch {
      this.error =
        "Browser storage is unavailable. Keep this tab open until synced.";
    }
    if (this.closed) return;
    this.ready = true;
    this.onChange();
    this.connect();
    this.timer = setInterval(() => {
      if (this.responseDeadline && Date.now() > this.responseDeadline) {
        this.socket?.close();
        this.responseDeadline = 0;
      }
      for (const [id, p] of this.presence)
        if (p.expiresAt < Date.now()) this.presence.delete(id);
      this.requestSync();
      this.onChange();
    }, 5000);
  }
  private connect() {
    if (this.closed || this.offline) return;
    this.status = "Connecting";
    this.blocked = false;
    this.responseDeadline = Date.now() + 20000;
    this.onChange();
    const ws = new WebSocket(
      `${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/ws`,
    );
    this.socket = ws;
    ws.onopen = () => {
      this.attempts = 0;
      this.requested = true;
      if (!this.responseDeadline) this.responseDeadline = Date.now() + 20000;
      this.send("JOIN_DOCUMENT", {
        after: this.cursor,
        pendingIds: this.pending.map((o) => o.id),
      });
      this.status = "Syncing";
      this.onChange();
    };
    ws.onmessage = (e) => {
      this.incomingChain = this.incomingChain
        .then(async () => {
          if (this.closed || this.socket !== ws) return;
          const frame = JSON.parse(e.data);
          if (frame.version !== 1 || frame.documentId !== this.documentId)
            return;
          const p = frame.payload;
          if (frame.type === "SYNC_RESPONSE") {
            this.requested = false;
            if (!this.sending) this.responseDeadline = 0;
            const response = p as SyncResponse;
            if (response.cursor < this.cursor) return;
            if (response.snapshot) {
              const clock = this.replica.doc.clock;
              this.replica.doc = new CRDTDocument(response.snapshot);
              this.replica.doc.clock = Math.max(clock, this.replica.doc.clock);
              this.replica.doc.applyAll(this.pending);
            }
            this.replica.doc.applyAll(
              response.operations.map((o) => o.operation),
            );
            this.cursor = response.cursor;
            await this.persist();
            if (response.more) this.requestSync();
            else {
              this.status = this.blocked
                ? "Needs attention"
                : this.pending.length
                  ? "Syncing"
                  : "Saved";
              await this.flush();
            }
          }
          if (frame.type === "OPERATION_ACK") {
            const ids = new Set<string>(p.acknowledged);
            this.pending = this.pending.filter((op) => !ids.has(op.id));
            this.sending = false;
            this.responseDeadline = this.requested ? Date.now() + 20000 : 0;
            await this.persist(p.acknowledged);
            this.status = this.blocked
              ? "Needs attention"
              : this.pending.length
                ? "Syncing"
                : "Saved";
            this.requestSync();
            await this.flush();
          }
          if (frame.type === "DIRTY") this.requestSync();
          if (frame.type === "COMMENT_EVENT") this.onComment();
          if (frame.type === "PRESENCE_UPDATE") {
            if (p.expiresAt > Date.now()) this.presence.set(p.session, p);
            else this.presence.delete(p.session);
          }
          if (frame.type === "ERROR") {
            this.sending = false;
            this.requested = false;
            this.status = "Needs attention";
            this.blocked = true;
            this.responseDeadline = 0;
            this.error =
              p.message ?? "Sync failed. Your local edits are retained.";
          }
          this.onChange();
        })
        .catch((e) => {
          this.error = String(e);
          this.status = "Needs attention";
          this.onChange();
        });
    };
    ws.onclose = () => {
      if (this.socket !== ws) return;
      this.responseDeadline = 0;
      this.sending = false;
      this.requested = false;
      if (this.closed) return;
      this.status = this.offline ? "Offline" : "Reconnecting";
      this.onChange();
      if (!this.offline)
        this.retry = setTimeout(
          () => this.connect(),
          Math.min(15000, 500 * 2 ** this.attempts++) + Math.random() * 500,
        );
    };
    ws.onerror = () => ws.close();
  }
  private send(type: string, payload: unknown) {
    if (this.socket?.readyState === WebSocket.OPEN)
      this.socket.send(
        JSON.stringify({
          version: 1,
          type,
          documentId: this.documentId,
          payload,
        }),
      );
  }
  private requestSync() {
    if (
      this.socket?.readyState === WebSocket.OPEN &&
      !this.requested &&
      !this.offline
    ) {
      this.requested = true;
      if (!this.responseDeadline) this.responseDeadline = Date.now() + 20000;
      this.send("SYNC_REQUEST", { after: this.cursor });
    }
  }
  private persist(acknowledged: string[] = []) {
    const state = {
      snapshot: this.replica.doc.snapshot(),
      pending: [...this.pending],
      cursor: this.cursor,
    };
    this.storageChain = this.storageChain
      .catch(() => {})
      .then(() => this.io.save(this.key, state, acknowledged));
    return this.storageChain.catch(() => {
      this.error =
        "Could not save locally. Do not close this tab while offline.";
      this.onChange();
    });
  }
  async submit(ops: Op[]) {
    if (!ops.length) return;
    this.pending.push(...ops);
    this.status = this.blocked
      ? "Needs attention"
      : this.offline
        ? "Offline"
        : "Syncing";
    this.onChange();
    await this.persist();
    await this.flush();
  }
  private async flush() {
    let barrier: Promise<void>;
    do {
      barrier = this.storageChain;
      await barrier.catch(() => {});
    } while (barrier !== this.storageChain);
    if (
      this.sending ||
      this.blocked ||
      !this.pending.length ||
      this.offline ||
      this.socket?.readyState !== WebSocket.OPEN ||
      this.status === "Needs attention"
    )
      return;
    this.sending = true;
    if (!this.responseDeadline) this.responseDeadline = Date.now() + 20000;
    this.send("CRDT_OPERATION", { operations: this.pending.slice(0, 500) });
  }
  cursorUpdate(block: string, anchor: string, focus: string) {
    this.lastCursor = { block, anchor, focus };
    if (Date.now() - this.presenceSent > 60) {
      this.heartbeat();
    }
  }
  heartbeat() {
    this.presenceSent = Date.now();
    this.send("CURSOR_UPDATE", this.lastCursor);
  }
  setOffline(offline: boolean) {
    this.offline = offline;
    clearTimeout(this.retry);
    if (offline) {
      this.socket?.close();
      this.status = "Offline";
      this.presence.clear();
    } else {
      this.error = "";
      this.connect();
    }
    this.onChange();
  }
  stop() {
    this.closed = true;
    clearInterval(this.timer);
    clearTimeout(this.retry);
    this.socket?.close();
  }
}
