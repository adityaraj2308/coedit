# System architecture

**On this page**

- [Opening a document](#opening-a-document)
- [From typing to acknowledgment](#from-typing-to-acknowledgment)
- [Multiple nodes and repair](#multiple-nodes-and-repair)
- [Storage responsibilities](#storage-responsibilities)
- [Metadata and text are separate](#metadata-and-text-are-separate)
- [Security and recovery boundaries](#security-and-recovery-boundaries)


The browser keeps editing responsive. Backend nodes authorize and persist changes. PostgreSQL is authoritative; Redis supplies notifications rather than the only copy of an edit.

![CoEdit architecture](assets/diagrams/architecture.png)
*Illustration: both backend nodes share the database and notification service.*

## Opening a document

The React application loads workspaces and document metadata through REST APIs—HTTP requests for resources. The backend authenticates the cookie and checks access to the requested document. The synchronization client joins through a WebSocket and requests missing state.

A snapshot includes CRDT identifiers, deletion markers and registers, not merely the visible text. Later operations complete the state. Local pending operations are retained and overlaid so a server response does not silently erase unsent work.

## From typing to acknowledgment

```mermaid
sequenceDiagram
    participant A as Browser A
    participant S as Backend
    participant P as PostgreSQL
    participant B as Browser B
    A->>A: Apply edit and store pending operation
    A->>S: Submit operation
    S->>P: Validate and append transactionally
    P-->>S: Commit
    S-->>A: Acknowledge identifiers
    S-->>B: Notify available changes
    B->>S: Request missing operations
    S-->>B: Return durable changes
    B->>B: Merge and render
```

*Sequence illustration: Redis carries hints between backend nodes; it is omitted from this compact sequence.*

The server locks the document row, validates structure/limits and duplicate IDs, appends operations with durable sequence numbers and updates the plain-content projection. The acknowledgment follows the committed transactional call. Automatic snapshots reduce replay work.

An ACK removes confirmed local IDs; it does not advance the sync cursor past remote operations the browser has not fetched. This distinction prevents acknowledging one's own work from skipping someone else's edit.

## Multiple nodes and repair

Nginx routes traffic across backend-a/backend-b. Redis publishes a document-changed hint; nodes prompt clients to fetch durable state. Periodic synchronization, approximately every five seconds, repairs missed notification paths. Reconnection backs off with jitter and can reach another node.

Two backend instances do not provide database high availability: this configuration still has a shared PostgreSQL instance. Deployment resilience must be tested rather than inferred from container count.

## Storage responsibilities

| Location | Contents | Durability |
|---|---|---|
| Browser memory | Current replica and UI interaction | Current page/session |
| IndexedDB | Account/document cache and outbox | Subject to clearing/eviction/storage failures |
| PostgreSQL | Accounts, membership, metadata, operations, snapshots, comments | Retained volume plus separately managed backups |
| Redis | Hints/transient coordination | Ephemeral in Compose |

## Metadata and text are separate

Title alignment uses a dedicated authorized API and the V4 metadata fields. Clients refresh it every two seconds while an authenticated document is open and on focus/reconnect. Versions prevent delayed responses from reverting a newer observed setting. Concurrent updates use last committed value.

Comments, sharing and membership have their own APIs. None becomes offline-capable merely because text edits use a persistent CRDT queue.

## Security and recovery boundaries

HTTP requests check identity and resource access. WebSocket messages validate sessions and document access; edit acceptance requires edit permission. Read access is checked before broadcasting document messages, and periodic session checks remove revoked sessions.

Lagging clients can receive snapshots plus operation tails. The implementation imposes payload, batch, session and document-size limits. These are protective bounds, not measured capacity guarantees. Tombstones and history retain storage cost; arbitrary compaction would require a separate correctness design.

---

[Documentation home](README.md) · [Previous guide](06-TECHNOLOGY-STACK.md) · [Next guide](08-SECURITY-AND-PERMISSIONS.md)
