// Admin-only site analytics, for Guru's Analytics tab.
//
// GET /api/analytics?days=30 — page views and downloads counted by the
// root middleware (functions/lib/analytics.js) over the last N days.

import { requireAdminStrict } from "../lib/auth.js";
import { dayFor, ensureAnalyticsTable } from "../lib/analytics.js";
import { ensureResourceDownloadsTable } from "./resource-signup.js";

const ALLOWED_DAYS = [7, 30, 90, 365];

export async function onRequestGet(context) {
  const authErr = requireAdminStrict(context);
  if (authErr) return authErr;

  const { env, request } = context;
  const url = new URL(request.url);
  let days = parseInt(url.searchParams.get("days") || "30", 10);
  if (!ALLOWED_DAYS.includes(days)) days = 30;

  // "Last 7 days" includes today, so start 6 days back.
  const since = dayFor(new Date(Date.now() - (days - 1) * 86400000));
  const db = env.SITE_DB;

  // Make sure the table exists, so a fresh deployment shows zeros, not an error.
  await ensureAnalyticsTable(db);
  await ensureResourceDownloadsTable(db);

  const all = async (sql) => (await db.prepare(sql).bind(since).all()).results || [];

  {
    const [totals, daily, pages, downloads, sources, downloadSources, countries, first] =
      await Promise.all([
        all(`SELECT kind, SUM(count) AS count FROM site_visits WHERE day >= ? GROUP BY kind`),
        all(`SELECT day,
                    SUM(CASE WHEN kind = 'page' THEN count ELSE 0 END) AS pages,
                    SUM(CASE WHEN kind = 'download' THEN count ELSE 0 END) AS downloads
             FROM site_visits WHERE day >= ? GROUP BY day ORDER BY day`),
        all(`SELECT path, SUM(count) AS count FROM site_visits
             WHERE day >= ? AND kind = 'page' GROUP BY path ORDER BY count DESC LIMIT 25`),
        all(`SELECT path, SUM(count) AS count FROM site_visits
             WHERE day >= ? AND kind = 'download' GROUP BY path ORDER BY count DESC LIMIT 25`),
        all(`SELECT source, SUM(count) AS count FROM site_visits
             WHERE day >= ? AND kind = 'page' AND source NOT LIKE 'site:%'
             GROUP BY source ORDER BY count DESC LIMIT 15`),
        all(`SELECT path, source, SUM(count) AS count FROM site_visits
             WHERE day >= ? AND kind = 'download' GROUP BY path, source ORDER BY count DESC LIMIT 50`),
        all(`SELECT country, SUM(count) AS count FROM site_visits
             WHERE day >= ? GROUP BY country ORDER BY count DESC LIMIT 15`),
        db.prepare(`SELECT MIN(day) AS day FROM site_visits`).first(),
      ]);

    // People who gave their email on the download form, newest first.
    // downloadedAt is UTC; the cutoff is a day early so nothing near the
    // edge of the range is dropped.
    const { results: signups } = await db
      .prepare(
        `SELECT d.email, d.file, d.downloadedAt, s.firstName, s.tier
         FROM resource_downloads d LEFT JOIN subscribers s ON s.email = d.email
         WHERE d.downloadedAt >= ? ORDER BY d.downloadedAt DESC LIMIT 200`
      )
      .bind(new Date(Date.now() - days * 86400000).toISOString())
      .all();

    const total = (k) => totals.find((t) => t.kind === k)?.count || 0;

    return Response.json({
      days,
      since,
      tracking_since: first?.day || null,
      totals: { pages: total("page"), downloads: total("download") },
      daily,
      pages,
      downloads,
      sources,
      download_sources: downloadSources,
      countries,
      signups: signups || [],
    });
  }
}
