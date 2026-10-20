# Architecture

The browser owns a local CRDT replica. REST handles authentication, workspace/document metadata, comments, history and sharing. WebSocket protocol version 1 carries joins, synchronization requests, operations, acknowledgements, invalidations and presence.

PostgreSQL is authoritative. DocumentStore locks a document row, checks permissions, validates/deduplicates operations, assigns contiguous sequence numbers and updates document state transactionally. ACK follows the transaction. Reusing an operation ID with a different payload is rejected.

Redis Pub/Sub provides disposable invalidations and presence; clients obtain actual operations from PostgreSQL. Five-second anti-entropy synchronization repairs missed invalidations. Nginx balances two backend nodes. Existing sockets remain on their node until reconnect.

Snapshots retain materialized CRDT state and tombstones. Automatic snapshots occur after at least 500 new operations; sync pages contain at most 1,000 operations. The returned cursor is the last delivered sequence, not the server head. Document capacity limits are implementation bounds, not measured scalability.

Prometheus/Grafana configuration and structured JSON logging are supplied. The OpenTelemetry bridge has no configured exporter/collector. Runtime verification remains separate from configuration parsing.

The cleanup separates frontend view composition and lifecycle hooks without introducing a state-management library or changing the CRDT algorithm. Components receive narrowly typed application-model properties; the workspace page composes features. Styles retain their original cascade order.

AccountTokens manages hashed, expiring, single-use verification/reset tokens with database cooldowns. AccountMail schedules bounded SMTP delivery after commit; retry is through resend. Mandatory verified state and a session-version claim are checked by the existing JWT decoder for REST and WebSockets. Reset increments that version. V2 is additive but intentionally invalidates legacy sessions.

Native network events invoke the existing client offline/reconnect API after removal of the manual offline UI. The CRDT, SyncClient, Java engine, WebSocket message format and DocumentStore remain unchanged. Production Compose wraps the existing stack with Caddy and private services; local Compose adds loopback-only Mailpit.

## UX and lifecycle additions

AccountController handles guarded transactional profile anonymization; TrashController owns the soft-delete/restore/purge lifecycle. V3 adds deleted_at flags; Access excludes trashed documents and the JWT decoder excludes deleted users. The CRDT engine, DocumentStore, operation schema and WebSocket protocol are unchanged. EditorTools maps existing CRDT IDs to UTF-16 textarea offsets, serializes exports and emits existing KIND operations for the toolbar. Settings dialogs maintain a small navigation stack; no state-management library was added.
