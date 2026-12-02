// Guru's scripts and stylesheet are plain files in public/guru/, so their
// addresses never change. Cloudflare tells browsers to keep files like that
// for 4 hours, which meant Guru could run an old version for hours after a
// deploy. Guru's page itself is never cached, so after every build this adds
// a fingerprint of each file's contents to its address in that page:
//   <script src="/guru/js/guru-core.js?v=3f9a1c2e">
// A changed file gets a new address, and browsers fetch it at once.

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const ASSET_RE = /(<(?:script[^>]*\ssrc|link[^>]*\shref)=")(\/guru\/[^"?#]+\.(?:js|css))(?:\?v=[0-9a-f]+)?(")/g;

/** Rewrite one Guru page's HTML; `distDir` is the built site's root. */
export function versionGuruHtml(html, distDir) {
  return html.replace(ASSET_RE, (whole, before, url, after) => {
    const file = path.join(distDir, url);
    if (!existsSync(file)) return whole;
    const v = createHash("sha256").update(readFileSync(file)).digest("hex").slice(0, 10);
    return `${before}${url}?v=${v}${after}`;
  });
}

export function versionGuruAssets(distDir) {
  const page = path.join(distDir, "guru", "index.html");
  if (!existsSync(page)) return 0;
  const before = readFileSync(page, "utf8");
  const after = versionGuruHtml(before, distDir);
  writeFileSync(page, after);
  return (after.match(/\?v=[0-9a-f]+/g) || []).length;
}

/** Astro integration: runs at the end of every `astro build`. */
export default function guruAssetVersions() {
  return {
    name: "guru-asset-versions",
    hooks: {
      "astro:build:done": ({ dir, logger }) => {
        const n = versionGuruAssets(new URL(dir).pathname);
        logger.info(`fingerprinted ${n} Guru file links`);
      },
    },
  };
}
