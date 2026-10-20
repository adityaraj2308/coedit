# Source and visual notes

**On this page**

- [Source map](#source-map)
- [Visual provenance](#visual-provenance)
- [Evidence boundaries](#evidence-boundaries)
- [Reading offline](#reading-offline)


This documentation describes the supplied latest `CoEdit(2).zip`, including `THREE_UI_FIXES.md` and migration `V4__document_title_alignment.sql`. The application source was inspected but not modified. This package intentionally contains documentation and image assets only.

## Source map

Paths below identify files in the separately supplied application source; they are not broken hyperlinks to absent files in this documentation ZIP.

| Topic | Primary source locations |
|---|---|
| Latest changes and recorded tests | `THREE_UI_FIXES.md`, `VERIFICATION.md` |
| UI flows and labels | `frontend/src/pages`, `frontend/src/components/dialogs`, `frontend/src/features`, `frontend/src/hooks/useAppModel.ts` |
| CRDT representation | `frontend/src/crdt.ts`, backend CRDT implementation, `CRDT_DESIGN.md` |
| Offline synchronization | `frontend/src/sync.ts`, `frontend/src/storage.ts`, `frontend/public/sw.js` |
| Title alignment / exports | `DocumentTitle.tsx`, `titleAlignment.ts`, `pdfExport.ts`, `WorkspaceController.java`, V4 migration |
| Persistence and live messaging | `DocumentStore.java`, `CollaborationSocket.java`, backend event-bus implementation |
| Accounts and authorization | `AuthController.java`, `AccountController.java`, `AccountTokens.java`, `Access.java`, `SecurityConfig.java` |
| Trash and document lifecycle | `TrashController.java`, `DocumentController.java`, `WorkspaceController.java` |
| Runtime and infrastructure | `compose.yaml`, `compose.test.yaml`, `compose.production.yaml`, `infra` proxy/container/monitoring configuration |
| Dependencies and test runners | `frontend/package.json`, lockfiles, `backend/build.gradle`, `scripts` verification/acceptance files |

The documentation corrects the old notes' frontend service-name example: the actual Compose service is `web`. This is a documentation correction; application files were not changed.

## Visual provenance

All flow diagrams are original explanatory illustrations created for this package from the inspected implementation. Every diagram explicitly says **illustration—not an application screenshot**. The original CoEdit mark is copied unchanged from the supplied favicon asset.

There are no genuine application screenshots in this package. A usable Docker runtime and Chromium browser executable were unavailable in the documentation environment. Rather than fabricate screens, the guides use locally bundled PNG illustrations, with editable SVG companions, to explain journeys, editor areas, architecture and data flow.

PNG links work without Mermaid support. The architecture guide also includes a text-based Mermaid sequence for compatible Markdown viewers. All image references are local relative paths; no external image service is required.

## Evidence boundaries

Recorded test counts are attributed to the latest supplied report. The owner's local Docker experience is identified as user-reported. Documentation checks validate links, assets, source preservation and the worked CRDT example; they do not establish new full-stack test results.

No performance numbers, public deployment, external email delivery or production readiness are invented. Where runtime verification is missing, the guides describe expected behavior and how to verify it.

## Package validation results

- 16 Markdown documents and 17 diagram pairs (PNG plus SVG), with the unchanged original mark.
- 222 relative references checked, including 31 image references; no missing paths or heading anchors.
- SVG parsing and PNG integrity checks passed; the diagram contact sheet and architecture image were visually inspected.
- All 165 supplied source files compared byte-for-byte unchanged.
- The worked TypeScript example produced AXB / AYB locally and AYXB / AYXB after exchange and duplicate replay.
- Local and production Compose syntax validation passed with temporary placeholder environment values; no Docker services were started.

## Reading offline

Extract the ZIP while preserving its folder structure. Open `README.md` in VS Code Markdown Preview or another Markdown viewer. On GitHub, upload the documentation folder with its `assets` directory intact. Do not move images separately or rename files without updating relative links.

---

[Documentation home](README.md) · [Previous guide](14-PROJECT-WALKTHROUGH-FOR-INTERVIEWS.md)
