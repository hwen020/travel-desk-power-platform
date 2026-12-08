import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const profile = path.join(root, ".local", "browser-profile", "microsoft-dev");
const environmentId = process.env.TRAVEL_DESK_ENVIRONMENT_ID;
const target = process.argv[2] || (environmentId
  ? `https://make.powerapps.com/environments/${environmentId}/solutions`
  : "https://make.powerapps.com/");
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
