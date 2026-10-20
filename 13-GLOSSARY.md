# Glossary

Use this page when a technical word interrupts your reading. Examples refer to CoEdit.

| Term | Meaning and example |
|---|---|
| Acknowledgment | Confirmation that the server accepted an operation; lets the browser remove it from the pending queue. |
| API | A defined way for programs to request actions/data; CoEdit's browser requests documents through APIs. |
| Authentication | Checking who someone is, such as verifying a login session. |
| Authorization | Checking what that person may do, such as edit a particular document. |
| Backend | Server-side application that enforces permissions and saves data. |
| Backup | A separate recoverable copy of data; a database dump can support recovery after loss. |
| Block | One document unit, such as a paragraph, heading or checklist item. |
| Browser | The application used to open CoEdit, such as a supported desktop web browser. |
| Checkpoint | A saved document state used for history or efficient recovery. |
| Concurrency | Changes made without knowledge of each other, even if they occur at slightly different times. |
| Container | An isolated process environment packaged with its required software. |
| Convergence | Replicas reaching the same state after receiving the same accepted operations. |
| CRDT | Conflict-Free Replicated Data Type: data with deterministic rules for combining concurrent changes. |
| Database | Organized persistent storage; CoEdit uses PostgreSQL for authoritative application records. |
| Docker | Software for building and running containers. |
| Docker Compose | Configuration and commands for running related containers together. |
| Environment variable | A runtime setting supplied outside application code, such as a database connection setting. |
| Eventual consistency | Copies may differ temporarily, then agree when necessary changes are exchanged. |
| Frontend | The browser interface, including the workspace and editor. |
| HTTPS | HTTP protected by transport encryption; used for a public application's browser connection. |
| Idempotence | Repeating an operation has the same effect as applying it once; prevents duplicate retry letters. |
| IndexedDB | Browser storage used for cached documents and pending edits. |
| JWT | JSON Web Token: signed session information; CoEdit carries it in a protected cookie. |
| Logical clock | A counter used to order events; it is not your computer's date/time. |
| Mailpit | Local test inbox that captures outgoing application email. |
| Metadata | Information about a document, such as its title alignment, separate from its editable text. |
| Migration | An ordered database schema change, applied by Flyway. |
| Offline editing | Making supported local changes without a working server connection, for later synchronization. |
| Operation | A small edit instruction with an identity, such as inserting a character after another character. |
| Outbox | The local queue of operations awaiting acknowledgment. |
| Permission | A rule allowing an action on a resource, such as read or edit access. |
| PostgreSQL | Transactional database storing CoEdit's durable server data. |
| Presence | Temporary information about who is currently viewing/editing a document. |
| Redis | In-memory service used here for notifications and transient coordination, not authoritative document storage. |
| Replica | One copy of shared data, such as the document state in a browser. |
| REST API | HTTP endpoints for resource-oriented actions, such as loading document metadata. |
| Reverse proxy | A server that receives traffic and forwards it internally; Nginx routes CoEdit requests. |
| Role | A named permission level: Owner, Editor, Commenter or Viewer. |
| Snapshot | Stored CRDT state including information needed to apply future operations. |
| SMTP | The protocol the backend uses to hand email to a mail server. |
| Synchronization | Exchanging missing changes so replicas can agree. |
| Tombstone | A retained deletion marker that preserves references needed for merging. |
| Transaction | Database changes that commit together or fail together. |
| Volume | Docker-managed persistent storage that can outlive a container. |
| WebSocket | An open two-way browser/server connection used for continuous collaboration messages. |
| Workspace | A shared organizational space containing documents and members. |
| WSS | WebSocket transport protected by TLS encryption. |

For a worked example connecting replica, operation, concurrency and convergence, read [CRDTs explained simply](05-CRDT-EXPLAINED-SIMPLY.md).

---

[Documentation home](README.md) · [Previous guide](12-TROUBLESHOOTING-AND-FAQ.md) · [Next guide](14-PROJECT-WALKTHROUGH-FOR-INTERVIEWS.md)
