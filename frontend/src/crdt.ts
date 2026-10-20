/** CoEdit RGA. No network/editor library owns this state. IDs are clock@replica. */
export type Kind =
  | "paragraph"
  | "heading"
  | "bullet"
  | "number"
  | "quote"
  | "code"
  | "divider"
  | "checklist";
export type Op = {
  id: string;
  type: "B+" | "B-" | "T+" | "T-" | "KIND" | "CHECK";
  block?: string;
  after?: string;
  target?: string;
  value?: string;
};
export type Element = {
  id: string;
  after: string;
  value: string;
  block: string;
};
export type Snapshot = {
  elements: Element[];
  deleted: string[];
  registers: Record<string, { id: string; value: string }>;
  clock: number;
};
export const ROOT = "0@root";
export const kinds: Kind[] = [
  "paragraph",
  "heading",
  "bullet",
  "number",
  "quote",
  "code",
  "divider",
  "checklist",
];
export const compare = (a: string, b: string) => {
  const [ac, ar] = a.split("@"),
    [bc, br] = b.split("@");
  return Number(ac) - Number(bc) || (ar < br ? -1 : ar > br ? 1 : 0);
};
export const clockOf = (id: string) => Number(id.split("@")[0]);
const validId = (id: unknown): id is string =>
  typeof id === "string" &&
  /^[1-9][0-9]{0,14}@[A-Za-z0-9_-]{1,80}$/.test(id) &&
  Number.isSafeInteger(clockOf(id));
export function validate(op: Op) {
  if (
    !op ||
    !validId(op.id) ||
    !["B+", "B-", "T+", "T-", "KIND", "CHECK"].includes(op.type)
  )
    throw Error("Invalid operation");
  if (op.type.startsWith("T") || op.type === "KIND" || op.type === "CHECK")
    if (!validId(op.block)) throw Error("Invalid block");
  if (op.type.endsWith("+")) {
    if (op.after !== ROOT && !validId(op.after))
      throw Error("Invalid predecessor");
    if (clockOf(op.after!) >= clockOf(op.id))
      throw Error("Predecessor must precede insertion clock");
    if (
      op.type === "T+" &&
      ([...(op.value ?? "")].length !== 1 ||
        /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(
          op.value ?? "",
        ))
    )
      throw Error("Insert one Unicode scalar");
    if (op.type === "B+" && !kinds.includes(op.value as Kind))
      throw Error("Invalid block kind");
  }
  if (
    op.type.endsWith("-") &&
    (!validId(op.target) || clockOf(op.target) >= clockOf(op.id))
  )
    throw Error("Invalid deletion target");
  if (op.type === "KIND" && !kinds.includes(op.value as Kind))
    throw Error("Invalid kind");
  if (op.type === "CHECK" && !["true", "false"].includes(op.value ?? ""))
    throw Error("Invalid checkbox");
}
export class CRDTDocument {
  elements = new Map<string, Element>();
  deleted = new Set<string>();
  registers: Snapshot["registers"] = {};
  clock = 0;
  constructor(snapshot?: Snapshot) {
    if (snapshot) {
      snapshot.elements.forEach((e) => this.elements.set(e.id, { ...e }));
      this.deleted = new Set(snapshot.deleted);
      this.registers = structuredClone(snapshot.registers);
      this.clock = snapshot.clock;
    }
  }
  apply(op: Op) {
    validate(op);
    this.clock = Math.max(this.clock, clockOf(op.id));
    if (op.type.endsWith("+")) {
      const element = {
        id: op.id,
        after: op.after!,
        value: op.value!,
        block: op.type === "B+" ? ROOT : op.block!,
      };
      const old = this.elements.get(op.id);
      if (old && JSON.stringify(old) !== JSON.stringify(element))
        throw Error("ID collision");
      this.elements.set(op.id, element);
    } else if (op.type.endsWith("-"))
      this.deleted.add(`${op.type === "B-" ? ROOT : op.block}|${op.target}`);
    else {
      const key = `${op.block}|${op.type}`,
        previous = this.registers[key];
      if (!previous || compare(op.id, previous.id) > 0)
        this.registers[key] = { id: op.id, value: op.value! };
    }
  }
  applyAll(ops: Op[]) {
    ops.forEach((op) => this.apply(op));
    return this;
  }
  sequence(block = ROOT, includeDeleted = false): Element[] {
    const children = new Map<string, Element[]>();
    for (const e of this.elements.values())
      if (e.block === block) {
        const list = children.get(e.after) ?? [];
        list.push(e);
        children.set(e.after, list);
      }
    for (const list of children.values())
      list.sort((a, b) => compare(b.id, a.id));
    const stack = [...(children.get(ROOT) ?? [])].reverse(),
      result: Element[] = [];
    while (stack.length) {
      const e = stack.pop()!;
      if (includeDeleted || !this.deleted.has(`${block}|${e.id}`))
        result.push(e);
      const descendants = children.get(e.id) ?? [];
      for (let i = descendants.length - 1; i >= 0; i--)
        stack.push(descendants[i]);
    }
    return result;
  }
  text(block: string) {
    return this.sequence(block)
      .map((e) => e.value)
      .join("");
  }
  kind(block: Element): Kind {
    return (this.registers[`${block.id}|KIND`]?.value ?? block.value) as Kind;
  }
  checked(block: string) {
    return this.registers[`${block}|CHECK`]?.value === "true";
  }
  snapshot(): Snapshot {
    return {
      elements: [...this.elements.values()].sort((a, b) => compare(a.id, b.id)),
      deleted: [...this.deleted].sort(),
      registers: structuredClone(this.registers),
      clock: this.clock,
    };
  }
}
export class Replica {
  doc: CRDTDocument;
  client: string;
  constructor(client: string, doc = new CRDTDocument()) {
    this.client = client;
    this.doc = doc;
  }
  next() {
    return `${++this.doc.clock}@${this.client}`;
  }
  emit(fields: Omit<Op, "id">) {
    const op = { ...fields, id: this.next() };
    this.doc.apply(op);
    return op;
  }
  insertBlock(after = ROOT, kind: Kind = "paragraph") {
    return this.emit({ type: "B+", after, value: kind });
  }
  /** Prefix/suffix diff uses Unicode scalars; positions in the UI convert UTF-16 offsets. */
  edit(block: string, value: string, baseline?: Element[]): Op[] {
    const old = baseline ?? this.doc.sequence(block),
      next = [...value];
    let left = 0,
      right = 0;
    while (
      left < old.length &&
      left < next.length &&
      old[left].value === next[left]
    )
      left++;
    while (
      right < old.length - left &&
      right < next.length - left &&
      old[old.length - 1 - right].value === next[next.length - 1 - right]
    )
      right++;
    const ops: Op[] = [];
    for (const e of old.slice(left, old.length - right))
      ops.push(this.emit({ type: "T-", block, target: e.id }));
    let after = left ? old[left - 1].id : ROOT;
    for (const value of next.slice(left, next.length - right)) {
      const op = this.emit({ type: "T+", block, after, value });
      ops.push(op);
      after = op.id;
    }
    return ops;
  }
}
export function seedDocument() {
  const r = new Replica("seed");
  let after = ROOT;
  const ops: Op[] = [];
  for (const [kind, text] of [
    [
      "paragraph",
      "Good systems make collaboration feel effortless. Great systems keep that promise when the network disappears.",
    ],
    ["heading", "01  /  A shared understanding"],
    [
      "paragraph",
      "Distributed systems are useful. They let independent people work toward a shared outcome, without waiting for one another.",
    ],
    [
      "quote",
      "Consistency is a property of the system. Confidence is how it feels to use it.",
    ],
    ["heading", "02  /  Principles we build on"],
    [
      "checklist",
      "Every edit has an identity. No contribution is silently overwritten.",
    ],
    ["checklist", "Local first. Keep writing, even when the connection drops."],
    [
      "checklist",
      "Persist before acknowledging. A saved edit should stay saved.",
    ],
    [
      "code",
      "receive(operation)\n  validate → persist → acknowledge\n  broadcast → reconcile → converge",
    ],
    [
      "paragraph",
      "Try opening this document in a second window. Then take one offline and keep writing.",
    ],
  ] as [Kind, string][]) {
    const b = r.insertBlock(after, kind);
    ops.push(b, ...r.edit(b.id, text));
    after = b.id;
  }
  return ops;
}
