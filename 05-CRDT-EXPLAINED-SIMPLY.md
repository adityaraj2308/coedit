# CRDTs explained simply

**On this page**

- [Start with the problem](#start-with-the-problem)
- [Three moments in one example](#three-moments-in-one-example)
- [Six useful words](#six-useful-words)
- [Why identities matter more than positions](#why-identities-matter-more-than-positions)
- [The actual ordering rule](#the-actual-ordering-rule)
- [Deletion leaves a marker](#deletion-leaves-a-marker)
- [Why retries do not duplicate letters](#why-retries-do-not-duplicate-letters)
- [The implementation beneath the explanation](#the-implementation-beneath-the-explanation)
- [Offline-first needs more than a merge algorithm](#offline-first-needs-more-than-a-merge-algorithm)
- [What randomized tests establish](#what-randomized-tests-establish)
- [Three ideas to remember](#three-ideas-to-remember)


**A CRDT lets several copies combine changes using the same rules so they can eventually agree.** It stands for *Conflict-Free Replicated Data Type*. CoEdit applies these rules to document blocks and their text.

## Start with the problem

Alice and Ben both open a note containing **AB**. Alice adds X between the letters, producing **AXB**. Before receiving that edit, Ben adds Y in the same place, producing **AYB**.

If the server keeps only the latest whole-document save, one contribution can disappear. CoEdit instead exchanges instructions such as “insert this uniquely identified X after A,” allowing both inserts to remain represented.

![Concurrent insertions before and after merging](assets/diagrams/crdt-example.png)
*Illustration: with the identifiers used below, both copies settle on **AYXB**. This is not alphabetical sorting of typed letters.*

## Three moments in one example

| Moment | Alice's copy | Ben's copy | What it means |
|---|---|---|---|
| Before editing | AB | AB | Both know the same state |
| Before messages arrive | AXB | AYB | Temporary disagreement is normal |
| After both inserts arrive | AYXB | AYXB | The shared rule produces convergence |

Neither insert is discarded by a whole-document overwrite. The final order may differ from either temporary view, but both replicas agree after receiving the same operations.

## Six useful words

| Term | Plain meaning | Example |
|---|---|---|
| Replica | A local copy of shared data | Alice's browser |
| Operation | A small edit instruction | Insert X after A |
| Concurrency | Changes made without knowing about one another | Alice and Ben have not seen each other's insert |
| Synchronization | Exchanging missing changes | Each receives the other's operation |
| Eventual consistency | Temporary differences can disappear after communication | AXB and AYB settle |
| Convergence | Copies reach the same state | Both show AYXB |

“Eventually” requires communication to resume, operations to be accepted and access to remain valid. A permanently disconnected browser cannot learn unknown server changes.

## Why identities matter more than positions

“Character number two” is a moving target when someone inserts before it. CoEdit identifies the character itself. Think of each character as a labeled card: the label stays attached when other cards appear around it.

An insertion names its predecessor's identity. A deletion targets an identity. Each new operation uses a label such as `4@A`: a logical counter plus a replica identifier. The counter orders events; it is not a wall-clock timestamp.

## The actual ordering rule

CoEdit uses descending sibling identifier order: counter first, then replica string. These simplified identifiers explain the diagram:

| Element | ID | Predecessor |
|---|---|---|
| Block | `1@seed` | `0@root` |
| A | `2@seed` | `0@root` |
| Original B | `3@seed` | `2@seed` |
| Alice's X | `4@A` | `2@seed` |
| Ben's Y | `4@B` | `2@seed` |

X, Y and the original B all follow A. Descending comparison places `4@B` before `4@A` before `3@seed`, yielding **A Y X B**. The character value does not decide its position. Real sessions use generated replica identifiers.

## Deletion leaves a marker

![Rules behind deterministic replay](assets/diagrams/crdt-rules.png)
*Illustration: identity, ordering, deletion markers and idempotent replay work together.*

A tombstone is a retained deletion marker. It hides an element while preserving references that later operations may need. Another edit may still say “insert after that character.” Removing all evidence of the anchor would make recovery harder.

CoEdit retains valid out-of-order operations: a deletion arriving before its insertion is remembered, and an insert with a missing predecessor waits for that predecessor's place to become known. Traversal retains descendants of deleted anchors.

Deleting a whole block can make later character edits inside it invisible even though their operations remain represented. Convergence does not promise that every concurrent contribution remains visible.

## Why retries do not duplicate letters

Suppose an operation reaches the server but its acknowledgment is lost. The client retries with the same identity. Applying the same valid operation twice has the same effect as applying it once—called idempotence.

At the durable boundary, the same ID with a different payload is rejected as a collision. Safe duplicate handling means a genuine retry, not accepting conflicting content under one identity.

## The implementation beneath the explanation

CoEdit has matching TypeScript and Java implementations; it does not delegate this state to Yjs or Automerge.

| Part | Actual representation |
|---|---|
| Document | Predecessor forest of blocks, plus a character forest per block |
| Inserts | `B+` creates a block; `T+` creates one Unicode scalar character |
| Deletes | `B-` and `T-` record tombstones |
| Kind/checkbox state | `KIND` and `CHECK` use registers ordered by operation ID |
| Rendering | Depth-first traversal with descending sibling IDs |
| Snapshot | Elements, deletion markers, registers and logical clock |
| Acceptance | Structure/limit validation and transactional append under a document row lock |

A last-writer-wins register chooses one value according to an ordering rule. Here “last” means the higher operation ID, not the latest computer clock. Concurrent block-style changes choose one style rather than combining two incompatible styles.

Title alignment, title text, comments and sharing are separate application data. Alignment is saved metadata refreshed through REST; it does not alter character merge rules. Concurrent alignment writes use the database commit order.

## Offline-first needs more than a merge algorithm

![Local queue and durable recovery](assets/diagrams/offline.png)
*Illustration: storage remembers pending work; synchronization moves it; the CRDT defines the merge.*

The CRDT cannot remember anything after a browser closes unless its state is stored. CoEdit combines it with IndexedDB for pending operations and cached documents, WebSocket transport and PostgreSQL durability. Reconnect merges server state with the local queue and removes operations only after acknowledgment.

Browser storage may fail or be cleared. Access may be revoked. These are product-level concerns around the merge algorithm, not problems that the acronym alone solves.

## What randomized tests establish

A randomized schedule generates operations on several replicas, changes delivery order and introduces duplicates. Once every replica receives the same operations, the test compares results. Java/TypeScript parity checks that both implementations interpret a shared fixture consistently.

The supplied latest report records 1,000 TypeScript schedules and 1,000 standalone Java schedules, plus parity success. These test the generated cases; they are not a mathematical proof of all histories or a benchmark. They do not establish browser layout, production throughput or every database failure mode.

## Three ideas to remember

- Give changes stable identities instead of replacing entire copies.
- Apply the same merge and ordering rules everywhere.
- Pair those rules with storage, transport and permission checks.

CRDTs help copies agree. People still decide what the document should say.

---

[Documentation home](README.md) · [Previous guide](04-REAL-TIME-COLLABORATION.md) · [Next guide](06-TECHNOLOGY-STACK.md)
