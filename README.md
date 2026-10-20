<div align="center">

<img src="assets/readme/coedit-logo.svg" width="52" height="52" alt="Original CoEdit logo" />

# CoEdit

### Write together. Stay in sync.

**A CRDT-powered collaborative workspace for people who think and write together — even when their connection drops.**

<p>
  <img alt="React" src="https://img.shields.io/badge/React-19-5966c9?style=flat-square&logo=react&logoColor=white" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-6-5966c9?style=flat-square&logo=typescript&logoColor=white" />
  <img alt="Java" src="https://img.shields.io/badge/Java-21-5966c9?style=flat-square" />
  <img alt="Spring Boot" src="https://img.shields.io/badge/Spring_Boot-Backend-5966c9?style=flat-square&logo=springboot&logoColor=white" />
  <img alt="Docker" src="https://img.shields.io/badge/Docker-Compose-5966c9?style=flat-square&logo=docker&logoColor=white" />
</p>

[Explore features](#-what-coedit-can-do) · [See the screenshots](#-a-look-inside) · [Run locally](#-run-it-locally) · [Understand the CRDT](#-how-collaboration-works) · [Read the docs](#-project-guide)

</div>

![CoEdit visual overview — Write together, stay in sync](assets/readme/hero.svg)

> [!NOTE]
> **Project status:** Working local Docker setup; public deployment is not yet complete. Current development uses **Mailpit** to capture verification emails. Real SMTP delivery must be configured and tested before enabling public registration.

## ✨ What CoEdit can do

| ✍️ Shared writing | 🟢 Live collaboration | 🌐 Offline-first |
| :--- | :--- | :--- |
| Create workspaces and documents with a flexible, block-based editor. | See collaborators, their cursors and edits in a shared document. | Keep writing when disconnected; queued changes synchronize on reconnect. |
| **🔐 Private by default** | **🗃️ Documents you control** | **🛠️ Useful writing tools** |
| Verified accounts, roles, invitations, private access and read-only links. | Save, search, favorite, trash/restore and manage documents. | Block formatting, title alignment, comments and TXT / Markdown / PDF exports. |

<details>
<summary><strong>See the supported editor tools (click to expand)</strong></summary>

CoEdit supports paragraphs, headings, bullet and numbered lists, checklists, quotes, code blocks, dividers and document-title alignment (**left / center / right**). It also offers document comments and export to `.txt`, `.md` and `.pdf`.

**Not currently supported:** inline bold/italic/underline formatting, fully collaborative undo/redo, and live typing indicators. The interface does not pretend these are implemented.

</details>

## 📸 A look inside

These are **genuine screenshots supplied from local development builds**. Personal account details in editor screenshots have been obscured; parts of the interface may differ slightly from the newest build.

### Landing page — start writing together

![CoEdit local development landing page with Write together Stay in sync hero](assets/readme/landing-preview.webp)

### Workspace — documents, presence and collaboration

![CoEdit local workspace showing sidebar, document view and Share button](assets/readme/workspace-preview.webp)

### Editor — focus on the content

![CoEdit document editing surface with block toolbar and word count](assets/readme/editor-preview.webp)

## 🧠 How collaboration works

Instead of making the most recent save overwrite everyone else's work, CoEdit maintains **replicas** of shared document state. A CRDT (*Conflict-Free Replicated Data Type*) helps independently produced operations reach a consistent result.

![CoEdit offline, reconnect and merge CRDT flow](assets/readme/offline-merge.svg)

**A simple example:** Alex edits a document while connected. Sam loses internet and makes changes locally. When Sam reconnects, the queued operations are synchronized; with the same valid operations delivered, both replicas eventually converge. The exact merged text depends on where changes were made — convergence does not mean every concurrent edit is guaranteed to be semantically perfect.

<details>
<summary><strong>Under the hood: what prevents lost changes?</strong></summary>

- **Local replicas:** each browser holds a CRDT document representation.
- **Operations, not just full saves:** changes are identified and applied deterministically; duplicates are handled.
- **Offline outbox:** operations made while disconnected can be submitted later.
- **Server durability:** PostgreSQL records authorized operations and document state transactionally.
- **Recovery:** synchronization requests and periodic anti-entropy checks help clients catch up if notifications were missed.

Read [CRDT_DESIGN.md](CRDT_DESIGN.md) and [OFFLINE_SYNC.md](OFFLINE_SYNC.md) for exact algorithm details and limits.

</details>

## 🏗️ Architecture at a glance

![CoEdit architecture with browsers, Nginx, Spring Boot, PostgreSQL and Redis](assets/readme/architecture.svg)

| Component | What it does |
| :--- | :--- |
| **React + TypeScript + Vite** | Workspace UI, local CRDT replica and editing experience |
| **Java 21 + Spring Boot** | Authentication, authorization, REST APIs and WebSocket collaboration |
| **PostgreSQL 17** | Durable document operations, accounts and workspace data |
| **Redis 7** | Cross-backend presence and invalidation notifications |
| **Nginx** | Serves the frontend and routes HTTP / WebSocket traffic to two backend instances |
| **Docker Compose** | Runs the multi-service stack consistently on one machine |
| **Mailpit (local only)** | Captures signup verification and password-reset emails for testing |

**Important design detail:** Redis carries ephemeral signals; **PostgreSQL is authoritative** for persistent document operations. WebSockets provide realtime coordination, while REST also handles metadata, sharing and account workflows.

## 🚀 Run it locally

**Requirements:** Docker Desktop (Linux containers), Python 3 and an available terminal. Node.js is needed for frontend tests or development outside Docker. Java 21 is needed for host-side backend testing; Docker includes its own Java build image.

From the `coedit/` directory in **Windows CMD**:

**1. Initialize secrets — once for a completely new installation.**

```cmd
python scripts\init-env.py
```

If you already have a PostgreSQL volume, **reuse your original `.env`**. Generating new credentials for an old database causes `FATAL: password authentication failed for user "coedit"`.

**2. Build and start.**

```cmd
docker compose -f compose.yaml -f compose.test.yaml up --build -d --wait --wait-timeout 180
```

**3. Open the services.**

| Service | Local URL |
| :--- | :--- |
| CoEdit | **http://localhost:8088** |
| Mailpit development inbox | **http://localhost:8025** |

Register a new account → open Mailpit → click the verification link → log in → create a workspace and document. **Mailpit does not send to real Gmail addresses.**

<details>
<summary><strong>Everyday Docker commands</strong></summary>

```cmd
REM Show running services
docker compose -f compose.yaml -f compose.test.yaml ps

REM Follow logs
docker compose -f compose.yaml -f compose.test.yaml logs -f

REM Stop without deleting saved data
docker compose -f compose.yaml -f compose.test.yaml down

REM Rebuild after changes
docker compose -f compose.yaml -f compose.test.yaml up --build -d --wait --wait-timeout 180
```

**Never use `down -v` on a database you want to keep.** It deletes Compose-managed volumes. More setup, backup and troubleshooting detail is in [DEPLOYMENT_READY.md](DEPLOYMENT_READY.md).

</details>

<details>
<summary><strong>What if the backend is unhealthy?</strong></summary>

First inspect logs rather than wiping the database:

```cmd
docker compose -f compose.yaml -f compose.test.yaml logs --tail=150 backend-a backend-b
```

If the logs say `password authentication failed`, your `.env` password may not match the one used when the PostgreSQL volume was initialized. Restore the **original DB password** to preserve the data. Do **not** share your `.env` or reset a real database just to resolve this error.

</details>

## 🧪 Verification & boundaries

The latest supplied release report records these *source-level* checks:

| Check | Reported result |
| :--- | :--- |
| Frontend unit tests | **30 passed** |
| Java unit tests via cached-dependency fallback | **20 passed** |
| SSR rendering assertions | **44 passed** |
| Randomized CRDT checks | **1,000 schedules in TypeScript + 1,000 in Java**, plus parity |
| Frontend production build | **Passed** |

**Not established by those results:** a complete backend Gradle packaging run in Astra's environment, real-browser acceptance, all database integration tests, production uptime, load benchmarks, or a deployed security audit. Your local Docker experience is useful evidence but is not a substitute for formal acceptance tests. See [THREE_UI_FIXES.md](THREE_UI_FIXES.md) and [VERIFICATION.md](VERIFICATION.md) for the detailed reporting boundaries.

## 🔒 Security & privacy snapshot

- Verified accounts are required for authenticated workspace access; local testing uses Mailpit.
- Backend permission checks apply to protected REST and WebSocket operations. **Owner, Editor, Commenter and Viewer** roles have different capabilities.
- Read-only share links, invitations and document access can be restricted or revoked.
- Password recovery and account deletion have protected confirmation workflows.
- The **Explore without an account** experience is browser-local and separate from authenticated workspaces.
- **Public registration is disabled by default in the production configuration** until real email delivery is ready.

This is an overview of implemented controls, **not a claim of independent penetration testing**. Read [SECURITY.md](SECURITY.md).

## 📚 Project guide

Explore the technical side of CoEdit in the bundled documents:

| Where to go | What you'll learn |
| :--- | :--- |
| [Architecture](ARCHITECTURE.md) | System components, operation storage and cross-node flow |
| [CRDT design](CRDT_DESIGN.md) | Replica IDs, operations, tombstones and convergence rules |
| [Offline synchronization](OFFLINE_SYNC.md) | Outbox, reconnect, recovery and limitations |
| [Security](SECURITY.md) | Authentication, permissions and account lifecycle |
| [Deployment guide](DEPLOYMENT_READY.md) | Windows Docker setup, migration notes, SMTP and backups |
| [Verification report](VERIFICATION.md) | What passed and what is still unverified |
| [Latest three UI fixes](THREE_UI_FIXES.md) | Title alignment persistence and the latest UI refinements |
| [Interview guide](INTERVIEW_GUIDE.md) | How to explain CoEdit's engineering decisions |

## 🗺️ What's next?

- [ ] Complete full-stack, multi-user, offline/reconnect and persistence acceptance on Docker.
- [ ] Deploy the services with **HTTPS + WSS**, protected storage and backups.
- [ ] Configure a real SMTP provider; test signup and reset emails before opening public registration.
- [ ] Consider richer inline formatting and collaborative undo/redo only with tested CRDT-safe designs.

---

<div align="center">

**CoEdit — Good ideas grow together.**

<sub>Made to explore distributed shared state, reliability and a calmer collaborative writing experience.</sub>

</div>
