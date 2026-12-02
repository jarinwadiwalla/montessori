// The Yes / No buttons in a meeting invite email.
//
//   GET  /api/community/rsvp-link?e=<event>&m=<member>&t=<token>
//        What the confirm page shows: the meeting and their current answer.
//        Records nothing.
//   POST /api/community/rsvp-link  { e, m, t, a: "yes" | "no" }
//        Records the answer.
//
// No sign-in needed: the token, made when the email was sent, proves the
// link was addressed to this member for this meeting (see event-rsvp.js).

import {
  verifyRsvpToken,
  currentAnswer,
  setAnswer,
  sendRsvpEmail,
  notifyAdminOfAnswer,
  formatWhen,
} from "../../lib/event-rsvp.js";

const BAD_LINK = "This RSVP link isn't valid. Please use the buttons in the latest email, or answer on the Meetings page.";

async function load(env, { e, m, t }) {
  if (!(await verifyRsvpToken(env.UNSUBSCRIBE_SECRET, e, m, t))) {
    return { error: Response.json({ error: BAD_LINK }, { status: 403 }) };
  }
  const event = await env.SITE_DB.prepare(
    `SELECT id, capacity, status, title, description, starts_at, ends_at,
            timezone_note, location, link, updated_at
     FROM community_events WHERE id = ?`
  ).bind(e).first();
  const member = await env.SITE_DB.prepare(
    "SELECT id, name, email FROM community_members WHERE id = ? AND status = 'active'"
  ).bind(m).first();
  if (!event || !member) {
    return { error: Response.json({ error: "That meeting or membership could not be found." }, { status: 404 }) };
  }
  return { event, member };
}

function eventSummary(event) {
  return {
    title: event.title,
    when: formatWhen(event.starts_at),
    timezone_note: event.timezone_note || "",
    cancelled: event.status !== "visible",
    past: new Date(event.starts_at).getTime() < Date.now() - 3 * 3600 * 1000,
  };
}

export async function onRequestGet(context) {
  const { env, request } = context;
  const q = Object.fromEntries(new URL(request.url).searchParams);
  const { event, member, error } = await load(env, q);
  if (error) return error;

  return Response.json({
    event: eventSummary(event),
    first_name: (member.name || "").split(" ")[0],
    answer: await currentAnswer(env, event.id, member.id),
  });
}

export async function onRequestPost(context) {
  const { env, request } = context;
  let p;
  try {
    p = await request.json();
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  const a = String(p?.a || "");
  if (!["yes", "no"].includes(a)) {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }

  const { event, member, error } = await load(env, {
    e: String(p.e || ""), m: String(p.m || ""), t: String(p.t || ""),
  });
  if (error) return error;

  const summary = eventSummary(event);
  if (summary.cancelled || summary.past) {
    return Response.json(
      { error: summary.cancelled ? "This meeting has been cancelled." : "This meeting has already happened." },
      { status: 409 }
    );
  }

  const result = await setAnswer(env, event, member.id, a);
  if (result.full) {
    return Response.json({ error: "Sorry, this meeting is full." }, { status: 409 });
  }

  if (result.changed) {
    if (a === "yes") await sendRsvpEmail(env, member, event);
    await notifyAdminOfAnswer(env, { member, event, answer: a, previous: result.previous, via: "email" });
  }

  return Response.json({ ok: true, answer: a, event: summary });
}
