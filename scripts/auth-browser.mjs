import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mailToken } from "./mailpit.mjs";
const base = process.env.BROWSER_BASE || "http://localhost:8088";
const browser = await chromium.launch({
  headless: true,
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage(),
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const email = `browser-${crypto.randomUUID()}@example.test`,
    password = "browser-password-" + crypto.randomUUID();
  await page.goto(base + "/#register");
  await page
    .getByLabel("Your name", { exact: true })
    .fill("Browser acceptance");
  await page.getByLabel("Email address", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "Check your email.", exact: true })
    .waitFor();
  assert.equal(
    (await page.context().cookies()).filter((c) => c.name === "coedit_session")
      .length,
    0,
  );
  const token = await mailToken(email, "verify");
  await page.goto(base + "/#verify/" + token);
  await page.getByRole("button", { name: "Verify email", exact: true }).click();
  await page
    .getByRole("heading", { name: "Welcome back.", exact: true })
    .waitFor();
  await page.getByLabel("Email address", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await page.waitForURL("**/#home");
  await page.goto(base + "/#forgot-password");
  await page.getByLabel("Email address", { exact: true }).fill(email);
  await page
    .getByRole("button", { name: "Send reset link", exact: true })
    .click();
  await page
    .getByRole("status")
    .filter({ hasText: "If this address is eligible" })
    .waitFor();
  const reset = await mailToken(email, "reset");
  await page.goto(base + "/#reset/" + reset);
  await page.getByLabel("New password", { exact: true }).fill(password + "new");
  await page
    .getByLabel("Confirm new password", { exact: true })
    .fill(password + "new");
  await page
    .getByRole("button", { name: "Update password", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "Welcome back.", exact: true })
    .waitFor();
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      `Overflow at ${width}`,
    );
  }
  await page.keyboard.press("Tab");
  assert.ok(
    await page.evaluate(() => document.activeElement !== document.body),
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS: browser signup/pending/no session, verification, login, recovery/reset, responsive widths and focus",
  );
} finally {
  await browser.close();
}
