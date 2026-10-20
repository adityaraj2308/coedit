import { createRequire } from "node:module";
import fs from "node:fs/promises";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || "playwright");
await fs.mkdir("docs/screenshots", { recursive: true });
await fs.mkdir(".verification", { recursive: true });
const browser = await chromium.launch({
  headless: true,
  args: ["--no-sandbox"],
});
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:5173");
  await page.screenshot({
    path: "docs/screenshots/landing.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Explore the live editor" }).click();
  await page
    .getByRole("heading", {
      name: "Designing Distributed Systems",
      exact: true,
    })
    .waitFor();
  await page.waitForFunction(
    () => document.querySelectorAll("textarea[data-block]").length === 10,
  );
  await page.screenshot({
    path: "docs/screenshots/editor.png",
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Open comments", exact: true })
    .click();
  await page.screenshot({
    path: "docs/screenshots/comments.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Close panel", exact: true }).click();
  await page.keyboard.press("Control+k");
  await page.getByRole("dialog").waitFor();
  await page.screenshot({ path: "docs/screenshots/command-palette.png" });
  await page.keyboard.press("Escape");
  const other = await context.newPage();
  await other.goto("http://127.0.0.1:5173/#demo");
  await other.waitForFunction(
    () => document.querySelectorAll("textarea[data-block]").length === 10,
  );
  const first = page.locator("textarea[data-block]").first();
  const second = other.locator("textarea[data-block]").first();
  await first.fill("A shared beginning.");
  await other.waitForFunction(
    () =>
      document.querySelector("textarea[data-block]").value ===
      "A shared beginning.",
  );
  if (
    await page.getByRole("button", { name: "Try offline", exact: true }).count()
  )
    throw Error("Manual offline control remains");
  const network = await context.newCDPSession(page);
  await network.send("Network.enable");
  await network.send("Network.emulateNetworkConditions", {
    offline: true,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
  });
  await page.waitForFunction(() => !navigator.onLine);
  await first.fill("A shared offline beginning.");
  await second.fill("A shared beginning. Online too.");
  await network.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
  });
  await page.waitForFunction(() => navigator.onLine);
  await page.waitForTimeout(700);
  if ((await first.inputValue()) !== (await second.inputValue()))
    throw Error("Demo replicas diverged");
  const merged = await first.inputValue();
  if (!merged.includes("offline") || !merged.includes("Online too"))
    throw Error("Compatible offline edit missing");
  await page.reload();
  await page.waitForFunction(
    () => document.querySelectorAll("textarea[data-block]").length === 10,
  );
  if (
    (await page.locator("textarea[data-block]").first().inputValue()) !== merged
  )
    throw Error("Demo edits lost on refresh");
  await page
    .getByRole("button", { name: "Personal settings", exact: true })
    .click();
  await page.getByRole("button", { name: "Dark", exact: true }).click();
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.screenshot({
    path: "docs/screenshots/editor-dark.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: "docs/screenshots/editor-mobile.png",
    fullPage: true,
  });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > innerWidth,
  );
  if (overflow) throw Error("Mobile horizontal overflow");
  await fs.writeFile(
    ".verification/browser.json",
    JSON.stringify(
      {
        errors,
        merged,
        checks: [
          "landing",
          "editor",
          "comments",
          "command palette",
          "two-tab synchronization",
          "offline merge",
          "refresh persistence",
          "dark theme",
          "mobile viewport",
        ],
        date: new Date().toISOString(),
      },
      null,
      2,
    ),
  );

  if (errors.length) throw Error(errors.join("\n"));
  console.log("Browser audit passed:", merged);
} finally {
  await browser.close();
}
