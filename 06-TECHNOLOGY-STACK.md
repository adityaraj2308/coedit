# Technology stack

**On this page**

- [Browser technologies](#browser-technologies)
- [Server and data technologies](#server-and-data-technologies)
- [Runtime and verification technologies](#runtime-and-verification-technologies)


The frontend is what you see; the backend enforces access and saves data. CoEdit separates these responsibilities while keeping their document-merge rules compatible.

![Component responsibilities](assets/diagrams/architecture.png)
*Illustration: each component has a distinct role in collaboration.*

## Browser technologies

| Technology | What it means | CoEdit responsibility and example |
|---|---|---|
| React 19 | Interface library | Renders editor, workspaces and dialogs as state changes |
| TypeScript 6 | JavaScript with type checking | Defines API/operation shapes and catches incompatible use at build time |
| Vite 8 | Build/development tool | Produces browser assets for Nginx |
| Lucide React | Icon library | Supplies the application's existing toolbar icons |
| IndexedDB | Browser database | Keeps cached documents and pending-operation entries |
| Service worker | Browser-managed script | Caches the application shell, not arbitrary private API responses |
| pdf-lib/fontkit | PDF generation/font support | Produces downloadable PDFs with title alignment |
| BroadcastChannel | Same-origin tab messaging | Connects local demo tabs, not authenticated backend users |

React rendering is not saving. A component update can display a local edit before the backend has committed it.

## Server and data technologies

| Technology | What it means | CoEdit responsibility and example |
|---|---|---|
| Java 21 | Server language/runtime | Implements validation, access and CRDT logic |
| Spring Boot | Application framework | Hosts REST APIs, WebSockets and configuration |
| Spring Security | Security framework | Integrates session authentication and request protections |
| JDBC | SQL access interface | Performs transactional database work |
| PostgreSQL 17 | Transactional database | Durably stores accounts, documents, operations and related records |
| Redis 7.4 | In-memory service | Sends cross-node change hints and supports transient coordination |
| Flyway | Migration tool | Applies ordered schema changes, including title alignment |
| WebSocket | Persistent two-way connection | Carries collaboration messages |

A transaction commits related database changes together. This matters when an accepted operation and its saved document projection must stay consistent.

## Runtime and verification technologies

| Technology | Role | Example |
|---|---|---|
| Docker / Compose | Package and connect services | Starts backend nodes with database dependencies |
| Nginx | Static serving/reverse proxy | Routes API and WebSocket traffic |
| Caddy | Production HTTPS edge | Serves the owner's configured domain with TLS |
| Mailpit | Local email capture | Shows verification/reset messages |
| Prometheus / Grafana | Metrics collection/visualization | Scrapes backend metrics and displays dashboards |
| Gradle / JUnit | Java build/testing | Compiles and tests backend behavior |
| Testcontainers | Disposable integration infrastructure | Runs real database/service dependencies with Docker |
| Node test runner / Playwright | Logic/browser testing | Tests algorithms and real UI flows separately |

The supplied manifests and lockfiles are the source of exact dependency versions. Configuration is not runtime verification; see [testing](11-TESTING-AND-VERIFICATION.md).

---

[Documentation home](README.md) · [Previous guide](05-CRDT-EXPLAINED-SIMPLY.md) · [Next guide](07-SYSTEM-ARCHITECTURE.md)
