import test from "node:test";
import assert from "node:assert/strict";
import { syncStatus } from "../src/utils/syncStatus.ts";
test("save labels follow ACK state, network state and storage errors", () => {
  const client = { status: "Saving", offline: false, error: "" };
  assert.equal(syncStatus(client, false), "Saving…");
  assert.equal(
    syncStatus({ ...client, status: "Saved" }, false),
    "All changes saved",
  );
  assert.equal(
    syncStatus({ ...client, status: "Reconnecting" }, false),
    "Reconnecting…",
  );
  assert.equal(
    syncStatus({ ...client, offline: true }, false),
    "Working offline",
  );
  assert.match(
    syncStatus({ ...client, status: "Saved", error: "storage failed" }, false),
    /Unable to save/,
  );
  assert.equal(syncStatus(client, true), "Connected to this device");
});
