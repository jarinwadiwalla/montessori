-- ============================================================
-- Montessori Adolescent Collective: "No, I can't make it" answers
-- Apply with:
--   npx wrangler d1 execute montessori-db --remote --file schema/event-declines.sql
-- or paste it into the Cloudflare dashboard D1 console.
-- Additive only: creates one new table and touches nothing existing.
-- ============================================================

-- "Yes" answers stay in community_event_rsvps, as before, so every count
-- of who is coming keeps working unchanged. A member is in at most one of
-- the two tables for an event: answering one way removes the other.
CREATE TABLE IF NOT EXISTS community_event_declines (
  event_id TEXT NOT NULL,
  member_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (event_id, member_id)
);
CREATE INDEX IF NOT EXISTS idx_declines_event ON community_event_declines(event_id);
