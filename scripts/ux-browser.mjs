import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mailToken } from "./mailpit.mjs";
const base = process.env.BROWSER_BASE || "http://localhost:8088";
const browser = await chromium.launch({
  headless: true,
  args: ["--no-sandbox"],
});
try {
  const context = await browser.newContext({ acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) =>
    d.type() === "prompt" ? d.accept("DELETE") : d.accept(),
  );
  const email = `ux-${crypto.randomUUID()}@example.test`,
    password = "elevenchars";
  let response = await context.request.post(base + "/api/auth/register", {
    headers: { Origin: base },
    data: { email, password, name: "UX acceptance" },
  });
  assert.equal(response.status(), 200);
  response = await context.request.post(base + "/api/auth/verify-email", {
    headers: { Origin: base },
    data: { token: await mailToken(email, "verify") },
  });
  assert.equal(response.status(), 200);
  await page.goto(base + "/#landing");
  await page.getByRole("button", {name: "Log in", exact: true}).click();
  await page.waitForURL("**/#login");
  assert.equal(await page.getByLabel("Password", {exact: true}).getAttribute("minlength"), null);

  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({width, height: 1000});
    const input = await page.getByLabel("Password", {exact: true}).boundingBox();
    const login = await page.getByRole("button", {name: "Log in", exact: true}).boundingBox();
    assert.ok(login.y - (input.y + input.height) >= 15, "Login spacing");
  }
  await page.getByLabel("Email address", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("incorrect");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await page.getByRole("alert").filter({hasText: "Invalid email or password."}).waitFor();
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await page.waitForURL("**/#home");
  await page.locator(".profile .avatar").click();
  assert.equal(await page.getByRole("dialog").count(), 0);
  await page.locator(".profile small").click();
  assert.equal(await page.getByRole("dialog").count(), 0);
  await page
    .getByRole("button", { name: "Personal settings", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "Your settings", exact: true })
    .waitFor();
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.locator(".workspace-switch").click();
  await page
    .getByRole("button", { name: "Create a workspace", exact: true })
    .click();
  assert.equal(await page.getByLabel("Workspace name", {exact: true}).inputValue(), "");
  assert.equal(await page.getByLabel("Workspace name", {exact: true}).getAttribute("autocomplete"), "off");
  const modal = page.getByRole("dialog");
  const back = await modal.getByRole("button", {name: "← Back", exact: true}).boundingBox();
  const heading = await modal.getByRole("heading", {name: "Create a workspace", exact: true}).boundingBox();
  assert.ok(back.y < heading.y, "Back precedes workspace heading");
  assert.ok(await modal.getByRole("button", {name: "Close dialog"}).isVisible());
  await page.getByLabel("Workspace name", { exact: true }).fill("UX workspace");
  await page
    .getByRole("button", { name: "Create workspace", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Personal settings", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Manage workspace and members" })
    .click();
  await page.getByRole("button", { name: "← Back", exact: true }).click();
  await page
    .getByRole("heading", { name: "Your settings", exact: true })
    .waitFor();
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page
    .getByRole("button", { name: "New document", exact: true })
    .first()
    .click();
  await page.getByLabel("Document title", { exact: true }).fill("UX document");
  await page
    .getByRole("button", { name: "Create document", exact: true })
    .click();
  await page.waitForURL("**/#document/*");
  const id = page.url().split("#document/")[1];
  await page.getByRole("button", { name: "Start with a thought…" }).click();
  await page.locator(".blocks textarea").first().fill("Writing with CoEdit");
  await page.getByLabel("Active block format").selectOption("heading");
  await page.locator(".kind-heading textarea").waitFor();
  await page.getByRole("button", {name: "Change Heading block", exact: true}).click();
  await page.getByRole("menu", {name: "Block type"}).waitFor();
  await page.locator(".document-page h1").click();
  assert.equal(await page.getByRole("menu", {name: "Block type"}).count(), 0);
  for (const alignment of ["left", "center", "right"]) {
    await page.getByRole("button", {name: `Align title ${alignment}`, exact: true}).click();
    await page.waitForFunction(() => !document.querySelector('.title-alignment[aria-busy="true"]'));
    assert.equal(await page.locator(".document-page h1").evaluate(el => getComputedStyle(el).textAlign), alignment);
    await page.reload();
    await page.waitForFunction(expected => { const title = document.querySelector(".document-page h1"); return title && getComputedStyle(title).textAlign === expected; }, alignment);
  }
  for (const width of [390, 768, 1440, 1920]) {
    await page.setViewportSize({ width, height: 1000 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      `Overflow at ${width}`,
    );
  }
  await page
    .getByRole("button", { name: "Document settings", exact: true })
    .click();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download as Markdown", exact: true }).click();
  const download = await downloadPromise;
  assert.equal(download.suggestedFilename(), "UX document.md");
  assert.equal(await download.failure(), null);
  const pdfPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download as PDF", exact: true }).click();
  const pdf = await pdfPromise;
  assert.equal(pdf.suggestedFilename(), "UX document.pdf");
  assert.equal(await pdf.failure(), null);
  await page
    .getByRole("button", { name: "Move to Trash…", exact: true })
    .click();
  await page.waitForURL("**/#home");
  assert.equal(
    (await context.request.get(base + `/api/documents/${id}`)).status(),
    404,
  );
  await page.getByRole("button", { name: "Trash", exact: true }).click();
  await page.getByRole("button", { name: "Restore", exact: true }).click();
  assert.equal(
    (await context.request.get(base + `/api/documents/${id}`)).status(),
    200,
  );
  const before = (await context.cookies()).find(
    (c) => c.name === "coedit_session",
  ).value;
  await page
    .getByRole("button", { name: "Personal settings", exact: true })
    .click();
  await page.getByRole("button", { name: "Log out", exact: true }).click();
  await page.waitForURL("**/#landing");
  assert.equal(
    (
      await page.request.get(base + "/api/workspaces", {
        headers: { Cookie: `coedit_session=${before}` },
      })
    ).status(),
    401,
  );
  await page.goto(base + "/#login");
  await page.getByLabel("Email address", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await page.waitForURL("**/#home");
  const owned = await (
    await context.request.get(base + "/api/workspaces")
  ).json();
  assert.equal(owned.length, 1);
  assert.equal(owned[0].name, "UX workspace");
  const deletionCookie = (await context.cookies()).find(
    (c) => c.name === "coedit_session",
  ).value;
  await page
    .getByRole("button", { name: "Personal settings", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Delete Account…", exact: true })
    .click();
  assert.equal(await page.getByRole("button", {name: "Permanently delete account", exact: true}).isDisabled(), true);
  await page.keyboard.press("Escape");
  await page.getByRole("dialog", {name: "Delete account", exact: true}).waitFor();
  await page.getByLabel("Current password", { exact: true }).fill(password);
  await page
    .getByLabel("Type DELETE to confirm", { exact: true })
    .fill("DELETE");
  await page
    .getByRole("button", { name: "Permanently delete account", exact: true })
    .click();
  await page.waitForURL("**/#landing");
  assert.equal(
    (
      await page.request.get(base + "/api/workspaces", {
        headers: { Cookie: `coedit_session=${deletionCookie}` },
      })
    ).status(),
    401,
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS: gear-only settings, back navigation, workspace/document creation, block toolbar, responsive overflow, export, Trash/restore server-side logout revocation, automatic owned-resource deletion and Delete Account",
  );
} finally {
  await browser.close();
}
