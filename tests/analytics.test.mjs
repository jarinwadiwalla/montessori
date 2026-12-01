// Guru's Analytics tab: which requests count as visits, and what the
// admin endpoint reports.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createDb } from "./helpers/d1.mjs";
import { classifyVisit, recordVisit, sourceFor, dayFor } from "../functions/lib/analytics.js";
import { onRequestGet as analyticsGet } from "../functions/api/analytics.js";
import { onRequest as middleware } from "../functions/_middleware.js";

const SITE = "https://montessoriforadolescents.com";
const CHROME =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const INSTAGRAM_APP =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.0.0.25.101";

function req(path, headers = {}, method = "GET") {
  const r = new Request(SITE + path, {
    method,
    headers: { "User-Agent": CHROME, "Accept-Language": "en-US", ...headers },
  });
  Object.defineProperty(r, "cf", { value: { country: "US" } });
  return r;
}
const html = (status = 200) => new Response("<html></html>", { status, headers: { "Content-Type": "text/html; charset=utf-8" } });
const pdf = (status = 200) => new Response("%PDF", { status, headers: { "Content-Type": "application/pdf" } });

test("a person opening a page is counted, with where they came from", () => {
  const v = classifyVisit(req("/resources/", { Referer: "https://l.instagram.com/?u=x" }), html());
  assert.deepEqual(v, { kind: "page", path: "/resources/", source: "instagram", country: "US" });
});

test("a PDF download is counted, and a click from the Resources page says so", () => {
  const v = classifyVisit(
    req("/downloads/family-guidelines-todays-digital-world.pdf", { Referer: SITE + "/resources/" }),
    pdf()
  );
  assert.equal(v.kind, "download");
  assert.equal(v.source, "site:/resources/");
});

test("the Instagram in-app browser is a person, not a bot", () => {
  const v = classifyVisit(req("/", { "User-Agent": INSTAGRAM_APP }), html());
  assert.equal(v?.kind, "page");
});

test("bots, link previews, scripts and the team are not counted", () => {
  const skip = [
    req("/", { "User-Agent": "facebookexternalhit/1.1" }),
    req("/", { "User-Agent": "Googlebot/2.1" }),
    req("/", { "User-Agent": "curl/8.7.1" }),
    req("/", { "User-Agent": "" }),
    req("/", { "Accept-Language": "" }),
    req("/", { Cookie: "CF_Authorization=abc" }),
  ];
  for (const r of skip) assert.equal(classifyVisit(r, html()), null, r.headers.get("User-Agent"));
});

test("assets, API calls, probes, errors and later PDF byte ranges are not counted", () => {
  assert.equal(classifyVisit(req("/api/community/me"), html()), null);
  assert.equal(classifyVisit(req("/images/logo.png"), new Response("", { headers: { "Content-Type": "image/png" } })), null);
  assert.equal(classifyVisit(req("/wp-login.php"), html()), null);
  assert.equal(classifyVisit(req("/.env"), html()), null);
  assert.equal(classifyVisit(req("/resources/"), html(404)), null);
  assert.equal(classifyVisit(req("/resources/", {}, "HEAD"), html()), null);
  assert.equal(classifyVisit(req("/downloads/a.pdf", { Range: "bytes=65536-131071" }), pdf(206)), null);
  assert.equal(classifyVisit(req("/downloads/a.pdf", { Range: "bytes=0-65535" }), pdf(206))?.kind, "download");
});

test("sources: utm tag wins, then the referring site", () => {
  const u = (p) => new URL(SITE + p);
  assert.equal(sourceFor(req("/?utm_source=Newsletter"), u("/?utm_source=Newsletter")), "newsletter");
  assert.equal(sourceFor(req("/", { Referer: "https://jarin.substack.com/p/x" }), u("/")), "substack");
  assert.equal(sourceFor(req("/", { Referer: "https://linktr.ee/x" }), u("/")), "linktree");
  assert.equal(sourceFor(req("/", { Referer: "https://www.google.com/" }), u("/")), "google");
  assert.equal(sourceFor(req("/"), u("/")), "direct");
});

test("the endpoint needs the admin token and totals what was recorded", async () => {
  const db = createDb();
  const env = { SITE_DB: db, ADMIN_TOKEN: "t0ken" };
  const today = new Date();
  await recordVisit(db, { kind: "page", path: "/resources/", source: "instagram", country: "US" }, today);
  await recordVisit(db, { kind: "page", path: "/resources/", source: "instagram", country: "US" }, today);
  await recordVisit(db, { kind: "download", path: "/downloads/g.pdf", source: "site:/resources/", country: "ID" }, today);
  // Too old for a 7-day window.
  await recordVisit(db, { kind: "page", path: "/", source: "direct", country: "US" }, new Date(Date.now() - 40 * 86400000));

  const denied = await analyticsGet({ env, request: new Request(SITE + "/api/analytics") });
  assert.equal(denied.status, 401);

  const res = await analyticsGet({
    env,
    request: new Request(SITE + "/api/analytics?days=7", { headers: { "X-Admin-Token": "t0ken" } }),
  });
  const data = await res.json();
  assert.deepEqual(data.totals, { pages: 2, downloads: 1 });
  assert.equal(data.pages[0].path, "/resources/");
  assert.equal(data.pages[0].count, 2);
  assert.equal(data.sources[0].source, "instagram");
  assert.equal(data.download_sources[0].source, "site:/resources/");
  assert.equal(data.daily.length, 1);
  assert.equal(data.daily[0].day, dayFor(today));
});

test("middleware records a visit after the response, and a broken DB never breaks the page", async () => {
  const db = createDb();
  const pending = [];
  const ctx = (env) => ({
    env,
    request: req("/resources/", { Referer: "https://linktr.ee/x" }),
    next: async () => html(),
    waitUntil: (p) => pending.push(p),
  });
  const res = await middleware(ctx({ SITE_DB: db }));
  assert.equal(res.status, 200);
  await Promise.all(pending);
  const row = db.raw.prepare("SELECT * FROM site_visits").get();
  assert.equal(row.path, "/resources/");
  assert.equal(row.source, "linktree");
  assert.equal(row.count, 1);

  const broken = { prepare() { throw new Error("no such table: site_visits"); } };
  const res2 = await middleware(ctx({ SITE_DB: broken }));
  assert.equal(res2.status, 200);
});

test("a database without the table gets one on the first visit", async () => {
  const db = createDb();
  db.raw.exec("DROP TABLE site_visits");
  await recordVisit(db, { kind: "page", path: "/", source: "direct", country: "US" });
  assert.equal(db.raw.prepare("SELECT count FROM site_visits").get().count, 1);
});
