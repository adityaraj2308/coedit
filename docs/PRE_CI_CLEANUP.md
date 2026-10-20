# Pre-CI cleanup

The cleanup preserves the existing architecture, editor behavior and visual design. No product feature or CRDT redesign was introduced.

- App.tsx is now a small route selector. Pages compose feature components for editor, workspaces, comments, history and sharing. Shared dialogs/layout and API/types/utilities have explicit boundaries.
- Hooks separate application orchestration, document loading, React collaboration lifecycle and UI state. SyncClient remains responsible for transport and offline synchronization; no state-management library was added.
- Styles are split into ordered base, page, layout, editor, feature, component, theme and responsive files. Original cascade order is retained.
- Java sources use google-java-format through Spotless. Existing engine and application package boundaries are retained.
- Gradle wrapper, lockfiles, CI gates, portable verification scripts and safe environment examples are included. Generated output, caches, credentials, local logs and temporary evidence are excluded from the delivery.
- Documentation distinguishes executed unit/build checks from Docker/browser acceptance and known limitations. See VERIFICATION.md for results.

The available workspace at the start of this pass contained an older source snapshot than the prior documented checkpoint. Known checkpoint fixes and regression tests were restored: bounded request handling, WebSocket document isolation, offline write ordering and cursor handling, reconnect lifecycle guards, invitation routing, stable modal focus, nginx headers and offline shell caching. These address recorded bugs; collaboration protocol and CRDT ordering rules remain unchanged. Runtime integration of those fixes still requires CI.

Temporary pre/post SSR comparisons validated 14 route renderings. They are not shipped because they duplicate the original monolithic source. The maintained SSR smoke test and all existing engine/collaboration tests remain in the repository. Raw machine-specific logs are excluded; the verification record contains the useful outcomes.
