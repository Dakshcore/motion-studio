// Test helper: opens a content request from disk, fills every field, saves answers.json.
//   node scripts/fixtures/content-check.mjs <html> <outDir> [answer text]
// Prints the network requests the page made (data: and blob: are not network).
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
const [html, outDir, text = "test answer"] = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage({ acceptDownloads: true });
const requests = [];
page.on("request", (r) => requests.push(r.url()));
await page.goto(pathToFileURL(path.resolve(html)).href);
const fields = await page.locator("textarea[data-id]").count();
for (let i = 0; i < fields; i++) await page.locator("textarea[data-id]").nth(i).fill(`${text} ${i + 1}`);
const [download] = await Promise.all([page.waitForEvent("download"), page.click("button[type=submit]")]);
const file = path.join(path.resolve(outDir), download.suggestedFilename());
await download.saveAs(file);
const network = requests.filter((u) => !/^(data|blob|file):/.test(u));
const files = requests.filter((u) => u.startsWith("file:"));
console.log(JSON.stringify({ fields, images: await page.locator("img").count(), saved: file, fileRequests: files.length, networkRequests: network, said: await page.locator("#said").textContent() }));
await browser.close();
