// Meeting RSVPs: the confirmation email, Yes/No answers, the signed
// one-click links in invite emails, and the note that tells Jarin.
//
// "Yes" answers live in community_event_rsvps (as they always have), "No"
// answers in community_event_declines. A member is in at most one.

import { getTemplate, renderTemplate, greetingName } from "./email-templates.js";
import { inviteForEmail } from "./calendar.js";

const SITE = "https://montessoriforadolescents.com";
const FROM = "Montessori Adolescent Collective <newsletter@montessoriforadolescents.com>";

// "Sunday 4 October, 13:00 UTC" — built from the stored instant rather than
// typed, so it can never drift from what the event actually says.
export function formatWhen(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const date = new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC", weekday: "long", day: "numeric", month: "long",
  }).format(d);
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC", hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(d);
  return `${date}, ${time} UTC`;
}

export function esc(v) {
  return String(v ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// Confirmation is best-effort: the RSVP is already recorded, and losing the
// email is recoverable where losing the booking is not.
export async function sendRsvpEmail(env, member, event) {
  if (!env.RESEND_API_KEY) return;
  try {
    const tpl = await getTemplate(env, "event-rsvp");

    const when = formatWhen(event.starts_at);
    const whenBlock =
      `<table width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0;">` +
      `<tr><td style="background:#EEE4DB;border-left:4px solid #D0905B;border-radius:0 8px 8px 0;padding:18px 22px;">` +
      `<p style="margin:0;color:#3E312A;font-size:18px;">${esc(when)}</p>` +
      (event.timezone_note
        ? `<p style="margin:8px 0 0;color:#4A3F35;font-size:15px;">${esc(event.timezone_note)}</p>`
        : "") +
      `</td></tr></table>`;

    // Eleven of the twelve gatherings have no link yet. Promise one rather
    // than rendering a dead button.
    const joinBlock = event.link
      ? `<p style="margin:28px 0;"><a href="${esc(event.link)}" style="background:#3f265b;color:#ffffff;padding:14px 28px;border-radius:999px;text-decoration:none;display:inline-block;">Join the gathering</a></p>` +
        `<p style="color:#6b5b7d;font-size:14px;">Or paste this into your browser:<br>` +
        `<a href="${esc(event.link)}" style="color:#3f265b;word-break:break-all;">${esc(event.link)}</a></p>`
      : `<p>We will email you the joining link before we meet.</p>`;

    // The invite rides in the join block rather than its own placeholder,
    // so a template already edited in Guru gains it without being touched.
    const { calendarBlock, attachments } = inviteForEmail(event);

    const { subject, html } = renderTemplate(
      tpl,
      { greeting_name: greetingName(member.name), event_title: event.title, event_when: when, site: SITE },
      { when_block: whenBlock, join_block: joinBlock + calendarBlock }
    );

    const send = (withInvite) =>
      fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: FROM,
          to: [member.email],
          subject,
          html,
          ...(withInvite && attachments ? { attachments } : {}),
        }),
      });

    // The invite is a nicety; the confirmation is the point. If Resend
    // will not take the attachment, send the email without it rather than
    // not at all. The Google Calendar link in the body still works.
    let res = await send(true);
    if (!res.ok && attachments) {
      console.error("rsvp confirmation refused with invite attached", res.status);
      res = await send(false);
    }
    if (!res.ok) console.error("rsvp confirmation not sent", res.status);
  } catch (err) {
    console.error("rsvp confirmation failed", err);
  }
}

// --- recording an answer ----------------------------------------

/** "yes", "no", or "" if they have not answered. */
export async function currentAnswer(env, eventId, memberId) {
  const yes = await env.SITE_DB.prepare(
    "SELECT 1 AS x FROM community_event_rsvps WHERE event_id = ? AND member_id = ?"
  ).bind(eventId, memberId).first();
  if (yes) return "yes";
  const no = await env.SITE_DB.prepare(
    "SELECT 1 AS x FROM community_event_declines WHERE event_id = ? AND member_id = ?"
  ).bind(eventId, memberId).first();
  return no ? "no" : "";
}

export async function answerCounts(env, eventId) {
  const yes = await env.SITE_DB.prepare(
    "SELECT COUNT(*) AS n FROM community_event_rsvps WHERE event_id = ?"
  ).bind(eventId).first();
  const no = await env.SITE_DB.prepare(
    "SELECT COUNT(*) AS n FROM community_event_declines WHERE event_id = ?"
  ).bind(eventId).first();
  return { yes: yes?.n || 0, no: no?.n || 0 };
}

/**
 * Record "yes" or "no". Returns { ok, changed, previous } or
 * { ok: false, full: true } when a "yes" would go over capacity.
 * Answering the same way twice changes nothing, so nobody is emailed twice.
 */
export async function setAnswer(env, event, memberId, answer) {
  const previous = await currentAnswer(env, event.id, memberId);
  if (previous === answer) return { ok: true, changed: false, previous };

  const now = new Date().toISOString();
  if (answer === "yes") {
    if (event.capacity > 0) {
      const { yes } = await answerCounts(env, event.id);
      if (yes >= event.capacity) return { ok: false, full: true, previous };
    }
    await env.SITE_DB.prepare(
      `INSERT INTO community_event_rsvps (event_id, member_id, created_at) VALUES (?, ?, ?)
       ON CONFLICT(event_id, member_id) DO NOTHING`
    ).bind(event.id, memberId, now).run();
    await env.SITE_DB.prepare(
      "DELETE FROM community_event_declines WHERE event_id = ? AND member_id = ?"
    ).bind(event.id, memberId).run();
  } else {
    await env.SITE_DB.prepare(
      `INSERT INTO community_event_declines (event_id, member_id, created_at) VALUES (?, ?, ?)
       ON CONFLICT(event_id, member_id) DO NOTHING`
    ).bind(event.id, memberId, now).run();
    await env.SITE_DB.prepare(
      "DELETE FROM community_event_rsvps WHERE event_id = ? AND member_id = ?"
    ).bind(event.id, memberId).run();
  }
  return { ok: true, changed: true, previous };
}

/** Email Jarin (ADMIN_EMAIL) that someone answered. Best-effort. */
export async function notifyAdminOfAnswer(env, { member, event, answer, previous, via }) {
  if (!env.RESEND_API_KEY || !env.ADMIN_EMAIL) return;
  try {
    const { yes, no } = await answerCounts(env, event.id);
    const name = member.name || "A member";
    const said = answer === "yes" ? "Yes, they're coming" : "No, they can't make it";
    const changedNote = previous ? ` (changed from ${previous === "yes" ? "Yes" : "No"})` : "";
    const subject = `RSVP: ${name} said ${answer === "yes" ? "Yes" : "No"} to ${event.title}`;
    const html =
      `<div style="font-family:-apple-system,Segoe UI,sans-serif;font-size:16px;line-height:1.6;color:#3E312A;">` +
      `<p><strong>${esc(name)}</strong> answered <strong>${said}</strong>${changedNote} for ` +
      `<strong>${esc(event.title)}</strong> (${esc(formatWhen(event.starts_at))}).</p>` +
      `<p>So far: <strong>${yes}</strong> coming, <strong>${no}</strong> can't make it.</p>` +
      `<p style="color:#7a6a5c;font-size:14px;">Answered ${via === "email" ? "from the invite email" : "in the member portal"}. ` +
      `The full list is in Guru → Collective → Events → RSVPs.</p></div>`;
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: FROM, to: [env.ADMIN_EMAIL], subject, html }),
    });
    if (!res.ok) console.error("rsvp admin note not sent", res.status);
  } catch (err) {
    console.error("rsvp admin note failed", err);
  }
}

// --- one-click links in invite emails -----------------------------
//
// A newsletter can carry {{rsvpYesUrl:<event id>}} and {{rsvpNoUrl:<event id>}}.
// At send time each becomes a link for that one recipient, signed so that
// nobody can answer for someone else by editing the address. The link opens
// a page that asks them to confirm with one tap: email security scanners
// open every link in a message, and recording an answer on a mere visit
// would let a scanner answer Yes and No on a member's behalf.

const TAG_RE = /\{\{\s*rsvp(Yes|No)Url:([A-Za-z0-9_-]+)\s*\}\}/g;

async function hmac(secret, message) {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function rsvpToken(secret, eventId, memberId) {
  return hmac(secret, `rsvp|${eventId}|${memberId}`);
}

export async function verifyRsvpToken(secret, eventId, memberId, token) {
  if (!secret || !eventId || !memberId || typeof token !== "string") return false;
  const expected = await rsvpToken(secret, eventId, memberId);
  if (expected.length !== token.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ token.charCodeAt(i);
  return diff === 0;
}

export function hasRsvpTags(html) {
  TAG_RE.lastIndex = 0;
  return TAG_RE.test(String(html || ""));
}

/**
 * Replace the RSVP tags for one recipient. A recipient who is not an
 * active Collective member (or a send without the signing secret) gets the
 * Meetings page instead, where members answer after signing in.
 */
export async function fillRsvpTags(env, text, email) {
  if (!hasRsvpTags(text)) return text;
  const fallback = `${SITE}/collective/meetings/`;
  const member = email && env.UNSUBSCRIBE_SECRET
    ? await env.SITE_DB.prepare(
        "SELECT id FROM community_members WHERE lower(email) = lower(?) AND status = 'active'"
      ).bind(email).first()
    : null;

  const tokens = new Map();
  const out = [];
  let last = 0;
  TAG_RE.lastIndex = 0;
  for (const m of String(text).matchAll(TAG_RE)) {
    out.push(text.slice(last, m.index));
    last = m.index + m[0].length;
    const [, which, eventId] = m;
    if (!member) { out.push(fallback); continue; }
    if (!tokens.has(eventId)) tokens.set(eventId, await rsvpToken(env.UNSUBSCRIBE_SECRET, eventId, member.id));
    const q = new URLSearchParams({ e: eventId, m: member.id, a: which.toLowerCase(), t: tokens.get(eventId) });
    out.push(`${SITE}/collective/rsvp/?${q}`);
  }
  out.push(text.slice(last));
  return out.join("");
}
