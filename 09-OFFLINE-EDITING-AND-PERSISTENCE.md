# Offline editing and persistence

**On this page**

- [Connected editing](#connected-editing)
- [Disconnected editing](#disconnected-editing)
- [Recovery sequence](#recovery-sequence)
- [What survives?](#what-survives)
- [History and metadata](#history-and-metadata)
- [When access changes](#when-access-changes)


A visible edit and a confirmed server save are different moments. CoEdit uses a pending-operation queue to bridge them.

![Offline/reconnect timeline](assets/diagrams/offline.png)
*Illustration: both sides can change independently before their operations meet again.*

## Connected editing

A local operation updates the replica immediately. The client attempts to persist it in IndexedDB before transmission. The server validates and commits accepted operations to PostgreSQL, then acknowledges their IDs. Only confirmed IDs leave the pending queue.

A local storage error is important: memory-only work can disappear on close/crash. Browser storage is not a backup guarantee.

## Disconnected editing

An already loaded document can accept supported text edits locally. Another user may keep editing online, so copies can temporarily differ. Do not clear site data or assume pending work has appeared on a second device.

The service worker caches the application shell, not unseen documents or every private API response. Sharing, account actions, comments and alignment writes use online APIs.

## Recovery sequence

1. Reconnect with a valid session and rejoin the document.
2. Fetch missing operations or a current snapshot.
3. Overlay pending local operations.
4. Resend them with their original IDs.
5. Remove acknowledged entries and continue fetching remote changes.

Per-operation outbox storage and account/document keys help preserve additive queued work. An older cached snapshot must not roll the synchronization cursor backward. Matching retries are idempotent; conflicting content under a reused ID is rejected.

## What survives?

![Storage layers](assets/diagrams/persistence.png)
*Illustration: browser recovery storage and authoritative server storage have different failure modes.*

| Event | Expected retained data | Condition |
|---|---|---|
| Browser refresh | Cached state and pending queue | Browser storage available |
| Backend restart | Committed content/metadata | PostgreSQL volume retained |
| Redis restart | Document data | PostgreSQL remains intact; presence/hints may be lost |
| Normal Compose stop/start | Database records | Same project/volume |
| Volume deletion | No database retention | Destructive action |
| Browser data clearing | Unsent work may be lost | Server may never have received it |

These are implementation-based expectations, not new restart-test results. Back up and rehearse recovery before depending on a deployment.

## History and metadata

Committed title alignment is PostgreSQL metadata. It refreshes across collaborators and after reconnect; it is not an offline text operation. Its last known cached value can be displayed while disconnected.

Version restoration emits new operations rather than rewinding the log. History helps recover content, while database backups recover the installation. TXT/PDF exports are readable copies, not full CRDT/database backups.

## When access changes

An expired session requires signing in again. Revoked edit permissions must prevent accepting new unauthorized operations. Preserve pending work and diagnose connection/storage warnings before resetting the browser. Do not describe rejected operations as successfully synchronized.

---

[Documentation home](README.md) · [Previous guide](08-SECURITY-AND-PERMISSIONS.md) · [Next guide](10-DOCKER-AND-DEPLOYMENT.md)
