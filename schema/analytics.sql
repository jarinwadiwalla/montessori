-- Site analytics for Guru's Analytics tab.
--
-- One row per day + page (or download) + where the visitor came from +
-- country, holding a count. Nothing here identifies a person: no IP
-- addresses, no cookies, no user agents are stored, so the site still
-- needs no cookie banner.
--
-- Apply with:
--   npx wrangler d1 execute montessori-db --remote --file=schema/analytics.sql

CREATE TABLE IF NOT EXISTS site_visits (
  day     TEXT    NOT NULL,              -- YYYY-MM-DD, Bali time (Asia/Makassar)
  kind    TEXT    NOT NULL,              -- 'page' or 'download'
  path    TEXT    NOT NULL,              -- e.g. /resources/ or /downloads/x.pdf
  source  TEXT    NOT NULL DEFAULT 'direct',
  country TEXT    NOT NULL DEFAULT '',
  count   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, kind, path, source, country)
);

CREATE INDEX IF NOT EXISTS idx_site_visits_day ON site_visits(day);
