# Project walkthrough for interviews

**On this page**

- [A 30-second introduction](#a-30-second-introduction)
- [A two-minute explanation](#a-two-minute-explanation)
- [A five-minute technical walkthrough](#a-five-minute-technical-walkthrough)
- [Suggested live-demo sequence](#suggested-live-demo-sequence)
- [Questions and concise answers](#questions-and-concise-answers)
- [Evidence to quote responsibly](#evidence-to-quote-responsibly)


Use these as adaptable speaking notes, not a claim about a particular person's contribution, team size or production usage. Explain only work you can substantiate.

![A guided CoEdit journey](assets/diagrams/journey.png)
*Illustration: begin with the user experience, then explain the engineering behind it.*

## A 30-second introduction

“CoEdit is a collaborative workspace where people can organize documents and edit together. Its interesting engineering problem is keeping multiple document copies consistent when users type concurrently or temporarily disconnect. It combines a custom CRDT in TypeScript and Java with browser-side pending-operation storage, PostgreSQL persistence and WebSocket synchronization. The project also includes verified accounts, document permissions, comments, history and exports. The owner runs it locally in Docker; public deployment and broader runtime verification are separate milestones.”

## A two-minute explanation

Start with two people writing meeting notes. A normal whole-document save can replace another person's work. CoEdit represents edits as operations with stable identities, so each replica can combine them using the same ordering rules.

The browser applies edits immediately for responsive typing and stores pending operations locally. The backend checks access and commits accepted operations to PostgreSQL before acknowledging them. WebSockets carry collaboration messages. Redis notifies other backend nodes that durable changes are available; it is not the document database.

If a user disconnects, supported text changes can queue locally. Reconnect fetches remote changes, overlays pending work and retries operations. Stable identifiers prevent genuine retries from duplicating text. This depends on browser storage and retained access, so offline support has practical limits.

The surrounding product matters too: verification protects account creation, roles constrain editing, and history/Trash provide different recovery mechanisms. Tests cover CRDT schedules and Java/TypeScript parity, while real browser, database and node-failure checks need their own evidence. Avoid claiming that unit-test success proves production readiness.

## A five-minute technical walkthrough

| Time | Show or explain | Key point |
|---|---|---|
| 0:00–0:45 | Workspace and document | Establish the user's goal before discussing implementation |
| 0:45–1:45 | Two independent editing sessions | Local responsiveness and eventual convergence are separate properties |
| 1:45–2:30 | Worked CRDT example | Stable IDs, predecessor relationships, deterministic sibling order |
| 2:30–3:15 | Architecture diagram | PostgreSQL commits; Redis hints; WebSocket delivery; periodic repair |
| 3:15–4:00 | Offline/reconnect flow | Durable local queue, replay and acknowledgment discipline |
| 4:00–4:30 | Roles and protected actions | Server authorization is required even when the UI disables controls |
| 4:30–5:00 | Evidence and limitations | State actual test counts and unverified deployment gates accurately |

![Architecture for a technical explanation](assets/diagrams/architecture.png)
*Illustration: point to the durable database when explaining what survives a backend restart.*

## Suggested live-demo sequence

Prepare two disposable verified accounts in separate browser sessions. Use a document containing fictional meeting notes and a workspace where both accounts can edit. Rehearse the exact environment before presenting.

1. Show the workspace and create/open a document.
2. Type in both sessions and wait for synchronization to settle.
3. Point out presence/cursors, then change title alignment and wait for the second session's metadata refresh.
4. Disconnect one browser, make short edits on both sides, reconnect and compare the settled content.
5. Add a comment, preview history and download a PDF.
6. Demonstrate a viewer account's restrictions without trying to bypass them.
7. Explain the architecture and show the verification table.

Keep backend failure/restart demonstrations for a separate disposable setup and sufficient time. Never risk a presenter's real data just to make a demo more dramatic. If infrastructure fails, use the clearly labeled diagrams and say that the live step did not complete.

## Questions and concise answers

| Question | Answer |
|---|---|
| Why choose a CRDT? | It gives deterministic merge rules for concurrent operations and replay, supporting disconnected replicas without whole-document last-save overwrites. |
| Does it solve every conflict? | No. It guarantees tested consistency behavior under its rules, not that concurrent wording or style choices always match human intent. |
| Why both Java and TypeScript implementations? | The browser renders/merges locally; the server validates and reconstructs authoritative state. Parity tests reduce the risk of different interpretations. |
| Why not store only the final text? | Future operations need identifiers, predecessors and deletion markers. Plain text cannot reconstruct that merge context. |
| Why PostgreSQL and Redis? | PostgreSQL provides transactions and durable records. Redis carries fast cross-node hints; missed hints can be repaired from durable state. |
| What happens to duplicate messages? | Matching operation IDs/payloads are idempotent; conflicting payloads for an existing durable ID are rejected. |
| How does a reconnect avoid losing remote edits? | It fetches server state, overlays local pending operations and acknowledges only confirmed IDs; an ACK does not skip the remote synchronization cursor. |
| Is title alignment a CRDT operation? | No. It is versioned persisted metadata, refreshed via REST; it leaves body/text synchronization unchanged. |
| Can a viewer edit through a custom client? | The server checks document edit access, so hiding controls is not the security boundary. |
| What survives a backend restart? | Committed database state if the PostgreSQL volume remains; transient connections/presence must recover. Runtime proof needs a restart test. |
| What is a difficult tradeoff? | Retaining tombstones supports out-of-order merging but grows state; arbitrary cleanup would require careful design and compatibility tests. |
| How scalable is it? | No measured capacity is supplied. Two backend nodes and protection limits are architectural choices, not throughput evidence. |
| What would you improve next? | First close outstanding deployment/browser/failure verification, then prioritize measured bottlenecks and user needs; do not present future work as shipped. |

## Evidence to quote responsibly

The supplied latest report records 30 frontend tests, 44 SSR assertions, 20 Java unit tests through a cached fallback, 1,000 TypeScript schedules, 1,000 Java schedules and parity success. Twenty-one database integration methods were compiled but not executed there. SSR is not browser testing; fallback Java compilation is not a full production package.

The owner reports local Docker success. No production deployment, real SMTP delivery, benchmark, user count or uptime guarantee is established by this documentation. Refer interviewers to [the full verification record](11-TESTING-AND-VERIFICATION.md).

---

[Documentation home](README.md) · [Previous guide](13-GLOSSARY.md) · [Next guide](15-SOURCES-AND-VISUAL-NOTES.md)
