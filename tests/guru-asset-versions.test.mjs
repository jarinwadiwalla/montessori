// Guru's file links get a content fingerprint at build time, so browsers
// load the new code right after a deploy instead of a 4-hour-old copy.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { versionGuruHtml } from "../scripts/version-guru-assets.mjs";

function site(files) {
  const dir = mkdtempSync(path.join(tmpdir(), "guru-"));
  for (const [name, body] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    writeFileSync(path.join(dir, name), body);
  }
  return dir;
}

test("each Guru script and stylesheet link gets a fingerprint of its file", () => {
  const dir = site({ "guru/js/a.js": "one", "guru/css/g.css": "body{}" });
  const html = '<link rel="stylesheet" href="/guru/css/g.css"><script src="/guru/js/a.js"></script><script src="/other.js"></script>';
  const out = versionGuruHtml(html, dir);
  assert.match(out, /href="\/guru\/css\/g\.css\?v=[0-9a-f]{10}"/);
  assert.match(out, /src="\/guru\/js\/a\.js\?v=[0-9a-f]{10}"/);
  assert.match(out, /src="\/other\.js"/, "only Guru's own files");
});

test("the fingerprint changes when the file changes, and only then", () => {
  const html = '<script src="/guru/js/a.js"></script>';
  const v = (dir) => versionGuruHtml(html, dir).match(/\?v=([0-9a-f]+)/)[1];
  assert.equal(v(site({ "guru/js/a.js": "same" })), v(site({ "guru/js/a.js": "same" })));
  assert.notEqual(v(site({ "guru/js/a.js": "old" })), v(site({ "guru/js/a.js": "new" })));
  // Running twice does not stack fingerprints.
  const dir = site({ "guru/js/a.js": "x" });
  assert.equal(versionGuruHtml(versionGuruHtml(html, dir), dir), versionGuruHtml(html, dir));
});
