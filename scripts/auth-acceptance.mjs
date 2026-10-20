import assert from "node:assert/strict";
import { WebSocket } from "ws";
import { mailToken } from "./mailpit.mjs";
const base = process.env.NODE_A || "http://localhost:8081",
  origin = process.env.APP_ORIGIN || "http://localhost:8088";
const email = `auth-${crypto.randomUUID()}@example.test`,
  password = "test-password-" + crypto.randomUUID();
async function request(path, body, cookie, method = "POST", retry = 0) {
  const res = await fetch(base + "/api" + path, {
    method,
    headers: {
      Origin: origin,
      "Content-Type": "application/json",
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: method === "GET" ? undefined : JSON.stringify(body),
  });
  if (res.status === 429 && retry < 2) {
    await res.arrayBuffer();
    await new Promise((r) => setTimeout(r, 60000));
    return request(path, body, cookie, method, retry + 1);
  }
  return {
    status: res.status,
    cookie: res.headers.get("set-cookie")?.split(";")[0],
    text: await res.text(),
  };
}
const signup = await request("/auth/register", {
  email,
  password,
  name: "Auth acceptance",
});
assert.equal(signup.status, 200);
assert.equal(signup.cookie, undefined);
assert.equal((await request("/auth/login", { email, password })).status, 403);
assert.equal(
  (await request("/workspaces", null, undefined, "GET")).status,
  401,
);
let token = await mailToken(email, "verify");
assert.equal(
  (await request("/auth/verify-email", { token: "invalid" })).status,
  400,
);
assert.equal((await request("/auth/verify-email", { token })).status, 200);
assert.equal((await request("/auth/verify-email", { token })).status, 400);
const login = await request("/auth/login", { email, password });
assert.equal(login.status, 200);
assert.equal((await request("/auth/forgot-password", { email })).status, 200);
assert.equal(
  (await request("/auth/forgot-password", { email: "unknown-" + email }))
    .status,
  200,
);
token = await mailToken(email, "reset");
const newPassword = "replacement-" + crypto.randomUUID();
assert.equal(
  (await request("/auth/reset-password", { token, password: newPassword }))
    .status,
  200,
);
assert.equal(
  (await request("/auth/reset-password", { token, password: newPassword }))
    .status,
  400,
);
assert.equal(
  (await request("/workspaces", null, login.cookie, "GET")).status,
  401,
);
assert.equal((await request("/auth/login", { email, password })).status, 401);
assert.equal(
  (await request("/auth/login", { email, password: newPassword })).status,
  200,
);
await new Promise((resolve, reject) => {
  const ws = new WebSocket(base.replace("http", "ws") + "/ws", {
    origin,
    headers: { Cookie: login.cookie },
  });
  const timeout = setTimeout(() => {
    ws.terminate();
    reject(Error("Revoked socket check timed out"));
  }, 5000);
  ws.on("open", () => {
    clearTimeout(timeout);
    ws.close();
    reject(Error("Revoked JWT opened a socket"));
  });
  ws.on("unexpected-response", (_req, res) => {
    clearTimeout(timeout);
    res.resume();
    try {
      assert.equal(res.statusCode, 401);
      resolve();
    } catch (e) {
      reject(e);
    }
  });
  ws.on("error", () => {});
});
console.log(
  "PASS: signup isolation, verification/reuse, reset/reuse, old password/session and WebSocket rejection, new login",
);
