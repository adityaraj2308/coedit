import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import AuthPage from "../src/pages/AuthPage";
import Landing from "../src/Landing";
import Editor from "../src/Editor";
import { BrowserDemo } from "../src/demo";
import { seedDocument } from "../src/crdt";
const landing = renderToStaticMarkup(
  <Landing onAuth={() => {}} onDemo={() => {}} />,
);
assert.ok(landing.includes("Explore the live editor"));
const client = new BrowserDemo(
  () => {},
  () => {},
);
client.ready = true;
client.replica.doc.applyAll(seedDocument());
client.replica.edit(
  client.replica.doc.sequence()[0].id,
  '<script>alert("test")</script>',
);
const editor = renderToStaticMarkup(
  <Editor
    client={client}
    editable={true}
    onComment={() => {}}
    onActive={() => {}}
  />,
);
assert.equal((editor.match(/<textarea/g) || []).length, 10);
assert.ok(editor.includes("&lt;script&gt;"));
assert.ok(!editor.includes("<script>"));
console.log(
  "PASS: landing, editor blocks and escaped text (3 SSR assertions).",
);

for (const route of [
  "login",
  "register",
  "verification-pending",
  "forgot-password",
  "verify/test",
  "reset/test",
]) {
  const html = renderToStaticMarkup(
    <AuthPage
      route={route}
      go={() => {}}
      setUser={() => {}}
      error=""
      setError={() => {}}
      toast=""
    />,
  );
  assert.ok(html.includes("Explore without an account"));
  assert.ok(html.includes("<form"));
  assert.ok(html.includes("aria-busy"));
}
console.log(
  "PASS: six account routes render accessible forms and preserve demo access (18 assertions).",
);

const { default: Sidebar } = await import(
  "../src/features/workspaces/WorkspaceSidebar"
);
const { default: Toolbar } = await import(
  "../src/features/editor/FormattingToolbar"
);
const { default: DeleteAccount } = await import(
  "../src/components/dialogs/DeleteAccount"
);
const sidebar = renderToStaticMarkup(
  <Sidebar
    sidebar={false}
    setSidebar={() => {}}
    setModal={() => {}}
    demo={true}
    currentWorkspace={undefined}
    active={null}
    filter="home"
    setFilter={() => {}}
    setActive={() => {}}
    go={() => {}}
    documents={[]}
    openDocument={async () => {}}
    user={null}
  />,
);
assert.ok(sidebar.includes('<div class="profile">'));
assert.ok(sidebar.includes('aria-label="Personal settings"'));
assert.ok(!sidebar.includes('<button class="profile"'));
const toolbar = renderToStaticMarkup(
  <Toolbar
    client={client}
    editable={true}
    block={client.replica.doc.sequence()[0].id}
    wide={true}
    onWidth={() => {}}
  />,
);
assert.equal((toolbar.match(/<option/g) || []).length, 8);
assert.ok(toolbar.includes('aria-label="Active block format"'));
const deletion = renderToStaticMarkup(<DeleteAccount onDeleted={() => {}} />);
assert.ok(deletion.includes('pattern="DELETE"'));
assert.match(deletion, /autocomplete="current-password"/i);
const signup = renderToStaticMarkup(
  <AuthPage
    route="register"
    go={() => {}}
    setUser={() => {}}
    error=""
    setError={() => {}}
    toast=""
  />,
);
assert.ok(
  signup.includes('minLength="11"') || signup.includes('minlength="11"'),
);
assert.ok(signup.includes("At least 11 characters"));
assert.ok(!signup.includes("up to 72 UTF-8 bytes"));
console.log(
  "PASS: sidebar gear-only target, toolbar formats, deletion safeguards and password helper (10 SSR assertions).",
);

const login = renderToStaticMarkup(
  <AuthPage
    route="login"
    go={() => {}}
    setUser={() => {}}
    error=""
    setError={() => {}}
    toast=""
  />,
);
assert.doesNotMatch(login, /minlength=/i);
assert.ok(!login.includes("At least 11 characters"));
assert.ok(
  login.includes('autoComplete="current-password"') ||
    login.includes('autocomplete="current-password"'),
);
console.log(
  "PASS: login accepts nonempty passwords without signup minimum (3 assertions).",
);

const { default: DocumentTitle } = await import(
  "../src/features/editor/DocumentTitle"
);
const { Modal } = await import("../src/ui");
for (const alignment of ["left", "center", "right"] as const) {
  const markup = renderToStaticMarkup(
    <DocumentTitle
      active={{
        id: "title-test",
        title: "Preserved title",
        workspace_id: "w",
        role: "EDITOR",
        title_alignment: alignment,
      }}
      setActive={() => {}}
      editable={true}
      demo={false}
      offline={false}
    />,
  );
  assert.ok(markup.includes(`text-align:${alignment}`));
  assert.equal((markup.match(/aria-pressed="true"/g) || []).length, 1);
}
const workspaceModal = renderToStaticMarkup(
  <Modal
    title="Create a workspace"
    onClose={() => {}}
    onBack={() => {}}
    backInHeader
  >
    <input name="name" />
  </Modal>,
);
assert.ok(workspaceModal.indexOf("← Back") < workspaceModal.indexOf("<h2>"));
assert.ok(workspaceModal.includes('aria-label="Close dialog"'));
const readonlyTitle = renderToStaticMarkup(
  <DocumentTitle
    active={{
      id: "title-test",
      title: "Preserved title",
      workspace_id: "w",
      role: "VIEWER",
    }}
    setActive={() => {}}
    editable={false}
    demo={false}
    offline={false}
  />,
);
assert.ok(readonlyTitle.includes("text-align:left"));
assert.ok(!readonlyTitle.includes("<button"));
console.log(
  "PASS: title alignments, selected controls, read-only default and workspace header (10 SSR assertions).",
);
