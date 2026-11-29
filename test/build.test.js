import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const distDir = join(rootDir, "dist");

test("build.js produces valid MV3 manifest and all referenced dist artifacts", () => {
  execFileSync(process.execPath, [join(rootDir, "build.js")], {
    cwd: rootDir,
    stdio: "pipe",
  });

  const manifestPath = join(distDir, "manifest.json");
  assert.ok(existsSync(manifestPath), "dist/manifest.json should exist");

  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.omnibox?.keyword, "@mcp");

  const referencedFiles = [
    manifest.background?.service_worker,
    manifest.options_page,
    ...Object.values(manifest.icons || {}),
    ...Object.values(manifest.action?.default_icon || {}),
    ...(manifest.sandbox?.pages || []),
    ...(manifest.web_accessible_resources || []).flatMap((r) => r.resources || []),
    "options/options.js",
    "options/options.css",
    "renderer/resource-viewer.html",
    "renderer/resource-viewer.js",
    "icon.png",
  ].filter(Boolean);

  for (const relPath of new Set(referencedFiles)) {
    const fullPath = join(distDir, relPath);
    assert.ok(existsSync(fullPath), `Expected dist/${relPath} to exist`);
    assert.ok(statSync(fullPath).size > 0, `Expected dist/${relPath} to be non-empty`);
  }
});
