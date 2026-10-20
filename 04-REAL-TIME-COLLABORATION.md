# Real-time collaboration

**On this page**

- [Try it with two accounts](#try-it-with-two-accounts)
- [What the interface shows](#what-the-interface-shows)
- [How WebSockets help](#how-websockets-help)
- [When edits overlap](#when-edits-overlap)
- [Offline and reconnect](#offline-and-reconnect)
- [Across backend nodes](#across-backend-nodes)


CoEdit lets people edit the same document without taking turns. Each browser applies local text changes immediately, then exchanges operations—small descriptions of edits—with the server. After receiving the same accepted operations, replicas should converge to the same state.

![Two users collaborating](assets/diagrams/collaboration.png)
*Illustration: clients can connect to different backend nodes that share durable storage.*

## Try it with two accounts

1. Create a workspace and document; invite a second account and grant editing access.
2. Use separate browser profiles or an incognito session so login cookies are independent.
3. Open the same document in both sessions.
4. Type in different blocks, then try nearby positions in one block.
5. Wait for pending work to settle and compare the content.

A public read-only link does not grant editing rights. Use authenticated accounts with suitable roles for this demonstration.

## What the interface shows

| Indicator | Meaning | Boundary |
|---|---|---|
| Collaborator avatars | Other people currently present | Temporary, not an audit trail |
| Colored cursor/selection | A collaborator's position | Colors may repeat; cursor movement is not saved content |
| Synchronization status | Connection and pending work | Local visibility is not proof of database commit |
| Comments | Discussion about the document | Separate from text synchronization |

There is no separate “someone is typing” indicator. Presence expires after inactivity, so a disconnected person's avatar may remain briefly. Following an available avatar moves toward that person's known block.

## How WebSockets help

A WebSocket is a two-way connection that stays open. CoEdit uses it to join documents, send operations, receive acknowledgments and exchange presence. The backend checks access and commits accepted text changes to PostgreSQL.

Redis sends lightweight change hints between backend nodes. Nodes and clients fetch the durable changes rather than treating Redis as the only record of an edit. A periodic sync request also repairs missed notifications.

## When edits overlap

Two inserts at the same predecessor receive stable identifiers. A common ordering rule places both deterministically. One browser may briefly display its own insertion first before learning about the other.

Convergence means agreement, not necessarily ideal wording. A simultaneous deletion or block-style change can produce a result people want to revise. [The worked CRDT example](05-CRDT-EXPLAINED-SIMPLY.md) explains the exact ordering.

## Offline and reconnect

![Reconnect merges queued and remote work](assets/diagrams/offline.png)
*Illustration: the local queue preserves original operation identifiers when retrying.*

An already loaded document can accept supported local text edits offline. IndexedDB stores pending operations when browser storage succeeds. Reconnection retrieves remote state, overlays pending operations and retries them. A matching duplicate operation does not insert the same character twice.

Recovery depends on retained browser data, a valid session and continued access. Title alignment, sharing and comments use separate online APIs; offline text support does not make every feature available offline.

## Across backend nodes

The local stack has two backend instances using one PostgreSQL database and Redis. A reconnect can land on a different node and recover from durable state. A backend restart should retain acknowledged content when the database volume remains.

That is the implemented design, not a new failure-test result from this documentation task. See [verification](11-TESTING-AND-VERIFICATION.md) for the distinction between recorded tests, the owner's local report and unexecuted gates.

---

[Documentation home](README.md) · [Previous guide](03-COMPLETE-USER-GUIDE.md) · [Next guide](05-CRDT-EXPLAINED-SIMPLY.md)
