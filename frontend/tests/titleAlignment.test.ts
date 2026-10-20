import test from "node:test";
import assert from "node:assert/strict";
import { mergeTitleAlignment } from "../src/utils/titleAlignment.ts";
const doc = {
  id: "one",
  title: "Unchanged",
  workspace_id: "w",
  role: "EDITOR",
  title_alignment: "left" as const,
  title_alignment_version: 0,
};
test("alignment merges newer shared metadata without changing title or other fields", () => {
  const changed = mergeTitleAlignment(doc, {
    id: "one",
    title_alignment: "center",
    title_alignment_version: 2,
  });
  assert.deepEqual(changed, {
    ...doc,
    title_alignment: "center",
    title_alignment_version: 2,
  });
  assert.equal(
    mergeTitleAlignment(changed, {
      ...doc,
      title_alignment: "right",
      title_alignment_version: 1,
    }),
    changed,
  );
});
test("delayed alignment responses cannot affect another document or a closed editor", () => {
  assert.equal(
    mergeTitleAlignment(doc, {
      id: "two",
      title_alignment: "right",
      title_alignment_version: 99,
    }),
    doc,
  );
  assert.equal(mergeTitleAlignment(null, doc), null);
});
