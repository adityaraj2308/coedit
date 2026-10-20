# Offline synchronization

IndexedDB stores account/document-scoped snapshots, contiguous cursors and an additive outbox. A stale tab cannot replace a newer cached cursor. Pending writes commit before transmission; acknowledged IDs are removed transactionally. ACKs never advance the synchronization cursor because earlier remote operations may be unseen.

Reconnect reuses pending operation IDs. PostgreSQL deduplication makes retransmission safe. Server snapshots are combined with local pending operations. Rejections retain the outbox and block write retry until a new connection; an unanswered-response deadline triggers reconnect. Early unmount must not overwrite unloaded cached state.

The application shell is cached separately from authenticated APIs. Browser storage can be cleared or unavailable and is not an encrypted backup. Real network-offline refresh/reconnect behavior must be verified in a browser. Fake-indexeddb and socket doubles establish only the tested local invariants.

The React useCollaboration hook owns session startup, cleanup, heartbeat and before-unload registration. SyncClient retains transport and offline behavior; no second offline state store was added.

The visible “Try offline” control is removed. Native offline/online events call the existing offline/reconnect methods; transport and CRDT semantics remain unchanged. Saved labels follow the existing persistence-ACK state, and demo status remains device-local. Browser tests emulate network loss instead of clicking a product-only control.

## Access revocation and exports

A trashed document or deleted account cannot upload pending operations. Local pending edits remain on the device; they are never silently discarded to make a revoked request appear successful. Account exports require a fresh online authorization check; the browser demo exports its own isolated replica. Restoring a document requires reopening/reconnecting it; revoked public links stay revoked. Cursor positions use stable element anchors, including tombstone fallback; unknown anchors are hidden until known. Inline formatting and collaborative undo remain unsupported.
