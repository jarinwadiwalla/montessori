// POST   /api/community/rsvp  { event_id }  — I'm coming
// DELETE /api/community/rsvp  { event_id }  — actually, I'm not

import { requireMember } from "../../lib/community-auth.js";
import { sendRsvpEmail, setAnswer, notifyAdminOfAnswer } from "../../lib/event-rsvp.js";

export async function onRequestPost(context) {
  return answer(context, "yes");
}

// Taking an RSVP back in the portal counts as "No, I can't make it", so
// Jarin's list in Guru shows it.
export async function onRequestDelete(context) {
  return answer(context, "no");
}

async function answer(context, choice) {
  const { member, response } = await requireMember(context);
  if (response) return response;

  const { env, request } = context;
  const payload = await safeJson(request);
  const eventId = String(payload?.event_id || "");
  if (!eventId) return Response.json({ error: "Missing event id." }, { status: 400 });

  const event = await env.SITE_DB.prepare(
    `SELECT id, capacity, status, title, description, starts_at, ends_at,
            timezone_note, location, link, updated_at
     FROM community_events WHERE id = ?`
  )
    .bind(eventId)
    .first();

  if (!event || (choice === "yes" && event.status !== "visible")) {
    return Response.json({ error: "That event is no longer open." }, { status: 404 });
  }

  const result = await setAnswer(env, event, member.id, choice);
  if (result.full) {
    return Response.json({ error: "This event is full." }, { status: 409 });
  }

  // Only a real change emails anyone, so pressing the button twice does
  // not send a second confirmation.
  if (result.changed) {
    if (choice === "yes") await sendRsvpEmail(env, member, event);
    // Taking back an RSVP that was never made is not news for Jarin.
    if (choice === "yes" || result.previous === "yes") {
      await notifyAdminOfAnswer(env, { member, event, answer: choice, previous: result.previous, via: "portal" });
    }
  }

  const count = await env.SITE_DB.prepare(
    "SELECT COUNT(*) AS n FROM community_event_rsvps WHERE event_id = ?"
  )
    .bind(eventId)
    .first();

  return Response.json({ ok: true, going: choice === "yes", rsvp_count: count?.n || 0 });
}

async function safeJson(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
