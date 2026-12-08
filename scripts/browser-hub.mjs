import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const profile = path.join(root, ".local", "browser-profile", "microsoft-dev");
const target = process.argv[2] || "https://make.powerapps.com/environments/244e8fbe-9924-ed12-bc05-a4640cf2e508/solutions";
fs.mkdirSync(profile, { recursive: true });

const context = await chromium.launchPersistentContext(profile, {
  channel: "chrome",
  headless: false,
  viewport: { width: 1440, height: 960 },
  args: ["--disable-features=Translate"]
});
const page = context.pages()[0] || await context.newPage();
await page.goto(target, { waitUntil: "domcontentloaded", timeout: 120000 });
console.log(JSON.stringify({
  profile,
  url: page.url(),
  title: await page.title(),
  instruction: "Complete Microsoft sign-in/MFA in this dedicated browser. Do not copy cookies or tokens. Press Ctrl+C after login is complete."
}, null, 2));

process.on("SIGINT", async () => {
  await context.close();
  process.exit(0);
});
await new Promise(() => {});
