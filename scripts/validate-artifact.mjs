import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const projectRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
const workerPath = resolve(projectRoot, "dist/server/index.js");
const manifestPath = resolve(projectRoot, "dist/.openai/hosting.json");

const source = await readFile(workerPath, "utf8");
// A Sites checkout has its own manifest. The exported Vercel project serves
// browser assets from public/ and does not require private hosting metadata.
const hasManifest = await access(resolve(projectRoot, ".openai/hosting.json")).then(
  () => true, err => { if (err.code !== "ENOENT") throw err; return false; }
);
if (hasManifest) {
  JSON.parse(await readFile(manifestPath, "utf8"));
} else {
  const config = JSON.parse(await readFile(resolve(projectRoot, "vercel.json"), "utf8"));
  assert.equal(config.outputDirectory, "public");
  assert(config.rewrites.some(r => r.source === "/driver" && r.destination === "/driver.html"));
  for (const path of ["index.html", "driver.html"]) {
    const page = resolve(projectRoot, config.outputDirectory, path);
    const html = await readFile(page, "utf8");
    for (const [, asset] of html.matchAll(/<(?:script|link|img)\b[^>]*? (?:src|href)="([^"]+)"/g)) {
      if (!asset.startsWith("https://")) await access(resolve(dirname(page), asset));
    }
  }
  console.log("Verified Vercel customer and driver pages, routing and assets");
}

// A data URL forces ESM parsing even though the generated output has no package.json.
const moduleUrl = `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
const workerModule = await import(moduleUrl);
assert.equal(
  typeof workerModule.default?.fetch,
  "function",
  `${pathToFileURL(workerPath)} must export default.fetch`,
);

console.log("Artifact is valid ESM and exports default.fetch");
