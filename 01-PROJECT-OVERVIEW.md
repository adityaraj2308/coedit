# Project overview

**On this page**

- [The problem it addresses](#the-problem-it-addresses)
- [Who can use it?](#who-can-use-it)
- [What a workspace contains](#what-a-workspace-contains)
- [Comparison with familiar tools](#comparison-with-familiar-tools)
- [Limitations and future possibilities](#limitations-and-future-possibilities)


CoEdit is a workspace for shared writing. Its purpose is to let people organize documents and collaborate without passing around competing copies or waiting for someone else to finish editing.

![From individual work to shared writing](assets/diagrams/overview.png)
*Illustration: workspaces organize the work; synchronization keeps document copies consistent.*

## The problem it addresses

Suppose Alice and Ben open the same meeting note. Alice adds decisions while Ben adds next steps. If each browser saves the whole note independently, the last save could overwrite the other person's contribution. CoEdit instead exchanges small, identified operations and combines them using consistent rules.

A normal local editor only has to maintain one person's current copy. A collaborative editor also has to handle delayed messages, retries, concurrent edits, permissions and disconnected users.

## Who can use it?

| Audience | Example use |
|---|---|
| Small project team | Shared meeting notes and planning documents |
| Students | Group study notes and project explanations |
| Evaluators/recruiters | A concrete project demonstrating distributed-state reasoning |
| Developers | Exploring CRDTs, persistence and multi-node coordination |

These are suitable use cases, not evidence of real customer counts or deployment adoption.

## What a workspace contains

A workspace groups documents and members. A document contains ordered blocks such as paragraphs, headings and checklist items. Members have roles; individual documents can have explicit permissions and visibility settings. Comments discuss content without becoming characters in the text CRDT.

History records recoverable document states. Trash supports restoration after soft deletion. Exports create readable copies, but they do not preserve the entire application's permissions, operation log or comments as a restorable database backup.

## Comparison with familiar tools

CoEdit shares the idea of browser-based collaborative documents with Google Docs and the idea of organized workspaces with Notion. That helps explain the category; it does not imply their feature breadth, integrations, polish at scale or operational guarantees.

This implementation focuses on structured text blocks, concurrent editing, offline text recovery and access-controlled collaboration. It does not claim advanced word-processing features, collaborative undo/redo or an ecosystem of integrations.

## Limitations and future possibilities

Browser storage can be cleared or evicted. Offline support is for supported edits to already loaded documents, not every API action. Concurrent edits can converge to wording that still needs human revision. A two-backend configuration does not make the shared database highly available.

Useful future work begins with outstanding deployment/browser/failure verification and measured performance analysis. Additional editing features should follow actual needs; they are not described here as already shipped.

---

[Documentation home](README.md) · [Previous guide](README.md) · [Next guide](02-GETTING-STARTED.md)
