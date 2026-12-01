// Privacy-friendly visit counting for Guru's Analytics tab.
//
// The root middleware hands every response here. We decide whether it was
// a real person opening a page or downloading a file, and if so add one to
// a daily counter in D1 (schema/analytics.sql). No IPs, cookies or user
// agents are stored: only day, page, where the visit came from, and country.

export const ANALYTICS_HOST = "montessoriforadolescents.com";
const TIME_ZONE = "Asia/Makassar"; // Jarin is in Bali; days roll over at her midnight.

// Anything that announces itself as software rather than a browser. Link
// previews (Instagram, Facebook, WhatsApp, Substack) fetch pages too, and
// would otherwise look like visits every time a link is shared.
const BOT_UA =
  /bot|crawl|spider|slurp|scrap|facebookexternalhit|meta-external|preview|fetch|curl|wget|python|go-http|java\/|httpclient|okhttp|axios|node|deno|headless|phantom|puppeteer|playwright|lighthouse|pagespeed|pingdom|uptime|monitor|scan|feed|rss|validator|semrush|ahrefs|bytespider|gpt|claude|anthropic|perplexity|whatsapp|telegram|discord|slack|skype|embedly|pinterest|applebot|yandex|baidu|petal|dataforseo|zgrab|masscan|nmap/i;

// Paths that are never pages a person reads.
const SKIP_PREFIXES = ["/api/", "/guru", "/_assets/", "/_astro/", "/cdn-cgi/", "/images/", "/community-media/", "/fonts/"];
const PROBE = /wp-|\.php|\.env|\.git|admin|xmlrpc|\.well-known|phpmyadmin|cgi-bin/i;

export function isBot(request) {
  const ua = request.headers.get("User-Agent") || "";
  if (!ua || BOT_UA.test(ua)) return true;
  // Every real browser sends Accept-Language; almost no bot does.
  if (!request.headers.get("Accept-Language")) return true;
  return false;
}

export function dayFor(date = new Date()) {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

// Where the visit came from, as a short label Guru can show.
export function sourceFor(request, url) {
  const utm = (url.searchParams.get("utm_source") || "").trim().toLowerCase();
  if (utm) return utm.slice(0, 40);

  const ref = request.headers.get("Referer") || "";
  if (!ref) return "direct";
  let host, refUrl;
  try {
    refUrl = new URL(ref);
    host = refUrl.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "direct";
  }
  if (host === ANALYTICS_HOST) return "site:" + refUrl.pathname.slice(0, 80);
  if (/(^|\.)instagram\.com$/.test(host)) return "instagram";
  if (/(^|\.)facebook\.com$|(^|\.)fb\.com$|(^|\.)fb\.me$/.test(host)) return "facebook";
  if (/(^|\.)substack\.com$|substackcdn\.com$/.test(host)) return "substack";
  if (/(^|\.)linktr\.ee$/.test(host)) return "linktree";
  if (/(^|\.)google\./.test(host) && !/mail\.google/.test(host)) return "google";
  if (/mail\.google|outlook|mail\.yahoo|mail\./.test(host)) return "email";
  if (/(^|\.)bing\.com$/.test(host)) return "bing";
  if (/duckduckgo\.com$/.test(host)) return "duckduckgo";
  if (/(^|\.)(t\.co|twitter\.com|x\.com)$/.test(host)) return "x";
  if (/(^|\.)linkedin\.com$|lnkd\.in$/.test(host)) return "linkedin";
  if (/(^|\.)pinterest\./.test(host)) return "pinterest";
  return host.slice(0, 60);
}

// Decide whether this request/response is a visit worth counting.
// Returns { kind, path, source, country } or null.
export function classifyVisit(request, response) {
  if (request.method !== "GET") return null;
  const url = new URL(request.url);
  if (url.hostname !== ANALYTICS_HOST) return null;
  if (response.status !== 200 && response.status !== 206) return null;

  const path = url.pathname;
  if (SKIP_PREFIXES.some((p) => path.startsWith(p))) return null;
  if (PROBE.test(path)) return null;
  if (isBot(request)) return null;
  // Signed-in Guru admins (Cloudflare Access) are the team, not visitors.
  if ((request.headers.get("Cookie") || "").includes("CF_Authorization=")) return null;

  let kind;
  if (path.startsWith("/downloads/")) {
    // A PDF viewer may fetch one file in several byte ranges; count the
    // request that starts at the beginning only.
    const range = request.headers.get("Range");
    if (range && !/^bytes=0-/.test(range)) return null;
    kind = "download";
  } else {
    const type = response.headers.get("Content-Type") || "";
    if (!type.includes("text/html")) return null;
    // Real pages are "/" or end in "/"; anything with a file extension
    // here is a probe that the site answered with its fallback page.
    if (path !== "/" && !path.endsWith("/")) return null;
    if (/\.[a-z0-9]{2,5}\/?$/i.test(path)) return null;
    kind = "page";
  }

  return {
    kind,
    path: safeDecode(path).slice(0, 200),
    source: sourceFor(request, url),
    country: (request.cf && request.cf.country) || "",
  };
}

function safeDecode(s) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

// Same statements as schema/analytics.sql, so the table appears by itself
// the first time a visit is recorded on a database that does not have it.
const CREATE_SQL = [
  `CREATE TABLE IF NOT EXISTS site_visits (
     day TEXT NOT NULL, kind TEXT NOT NULL, path TEXT NOT NULL,
     source TEXT NOT NULL DEFAULT 'direct', country TEXT NOT NULL DEFAULT '',
     count INTEGER NOT NULL DEFAULT 0,
     PRIMARY KEY (day, kind, path, source, country))`,
  `CREATE INDEX IF NOT EXISTS idx_site_visits_day ON site_visits(day)`,
];

export async function ensureAnalyticsTable(db) {
  for (const sql of CREATE_SQL) await db.prepare(sql).run();
}

export async function recordVisit(db, visit, date = new Date()) {
  const insert = () =>
    db
      .prepare(
        `INSERT INTO site_visits (day, kind, path, source, country, count)
         VALUES (?, ?, ?, ?, ?, 1)
         ON CONFLICT (day, kind, path, source, country)
         DO UPDATE SET count = count + 1`
      )
      .bind(dayFor(date), visit.kind, visit.path, visit.source, visit.country)
      .run();
  try {
    await insert();
  } catch (err) {
    if (!/no such table/i.test(String(err && err.message))) throw err;
    await ensureAnalyticsTable(db);
    await insert();
  }
}
