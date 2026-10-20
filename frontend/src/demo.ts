import type { Op, Snapshot } from "./crdt.ts";
import { CRDTDocument, Replica, seedDocument } from "./crdt.ts";
import type { Presence } from "./sync";
/** Local demonstration transport. No claims of server durability or access enforcement. */
export class BrowserDemo {
  replica = new Replica(crypto.randomUUID());
  pending: Op[] = [];
  cursor = 0;
  presence = new Map<string, Presence>();
  status = "Local demo";
  error = "";
  offline = false;
  ready = false;
  private channel?: BroadcastChannel;
  private log = new Map<string, Op>();
  private timer?: ReturnType<typeof setInterval>;
  private session = crypto.randomUUID();
  private lastCursor = { block: "", anchor: "0@root", focus: "0@root" };
  private receive: (event: MessageEvent) => void;
  onChange: () => void;
  onComment: () => void;
  documentId = "demo";
  userId = "demo";
  constructor(onChange: () => void, onComment: () => void) {
    this.onChange = onChange;
    this.onComment = onComment;
    this.receive = (e) => {
      if (this.offline) return;
      const m = e.data;
      if (m.type === "ops") {
        this.apply(m.ops);
        this.channel?.postMessage({
          type: "ack",
          ids: m.ops.map((o: Op) => o.id),
        });
      }
      if (m.type === "hello")
        this.channel?.postMessage({ type: "ops", ops: [...this.log.values()] });
      if (m.type === "presence") this.presence.set(m.value.session, m.value);
      this.onChange();
    };
  }
  async start() {
    try {
      const stored: Op[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i)!;
        if (key.startsWith("coedit-demo-ops:"))
          stored.push(...JSON.parse(localStorage.getItem(key) ?? "[]"));
      }
      this.apply([...seedDocument(), ...stored]);
      this.channel = new BroadcastChannel("coedit-demo-v1");
      this.channel.onmessage = this.receive;
      this.channel.postMessage({ type: "hello" });
      this.timer = setInterval(() => {
        if (!this.offline) this.channel?.postMessage({ type: "hello" });
        for (const [id, p] of this.presence)
          if (p.expiresAt < Date.now()) this.presence.delete(id);
        this.onChange();
      }, 5000);
      this.ready = true;
      this.onChange();
    } catch {
      this.error = "Demo storage unavailable";
      this.ready = true;
      this.onChange();
    }
  }
  private apply(ops: Op[]) {
    this.replica.doc.applyAll(ops);
    ops.forEach((o) => this.log.set(o.id, o));
    try {
      localStorage.setItem(
        "coedit-demo-ops:" + this.session,
        JSON.stringify([...this.log.values()]),
      );
    } catch {
      this.error = "Local storage is full; keep this tab open.";
    }
    this.onChange();
  }
  async submit(ops: Op[]) {
    this.apply(ops);
    if (!this.offline) this.channel?.postMessage({ type: "ops", ops });
    this.status = this.offline ? "Offline" : "Local demo";
    this.onChange();
  }
  cursorUpdate(block: string, anchor: string, focus: string) {
    this.lastCursor = { block, anchor, focus };
    if (!this.offline)
      this.channel?.postMessage({
        type: "presence",
        value: {
          session: this.session,
          userId: this.session,
          name: "Guest " + this.session.slice(0, 3),
          block,
          anchor,
          focus,
          expiresAt: Date.now() + 30000,
        },
      });
  }
  heartbeat() {
    const { block, anchor, focus } = this.lastCursor;
    this.cursorUpdate(block, anchor, focus);
  }
  setOffline(offline: boolean) {
    this.offline = offline;
    this.status = offline ? "Offline" : "Local demo";
    if (!offline) {
      this.channel?.postMessage({ type: "ops", ops: [...this.log.values()] });
      this.channel?.postMessage({ type: "hello" });
    } else this.presence.clear();
    this.onChange();
  }
  stop() {
    clearInterval(this.timer);
    this.channel?.close();
  }
}
export type EditorClient = BrowserDemo | import("./sync").SyncClient;
export function exportText(snapshot: Snapshot) {
  const doc = new CRDTDocument(snapshot);
  return doc
    .sequence()
    .map((b) => doc.text(b.id))
    .join("\n\n");
}
