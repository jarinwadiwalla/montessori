// One way to send a transactional email, so a send that fails is never
// silent.
//
// The welcome emails used to hand their fetch to waitUntil with
// `.catch(() => {})` on the end. That discards everything: a refused key, a
// bounced domain, a 422 from Resend all look exactly like success, and
// nothing is written down. When a member said they never got their welcome
// there was no way to tell whether it had been sent.
//
// Now Resend's answer is read, and the outcome goes into `resend_events`,
// the same table the webhook and the campaign stats already use.
//
//   - A send Resend accepted is stored under the id Resend gives it, with
//     an empty `events` list. That is the shape campaign-stats calls a
//     snapshot, so the existing refresh logic will later ask Resend what
//     became of it. The webhook, once it is on, appends to the same row.
//   - A send that failed has no Resend id, so it is stored under a
//     `failed:` key Resend would never issue, with the reason in `events`.
//     A non-empty list marks it as settled, which it is: there is nothing
//     to go back and ask about.
//
// Nothing here throws. Email is the errand, not the point: a member is
// created, a payment is taken and a call is booked whether or not the
// message lands.

const RESEND_URL = "https://api.resend.com/emails";

/**
 * Send one email and record what happened.
 *
 * `label` names the sender for the log, e.g. "member-welcome".
 * Returns { ok, id, reason }: never throws, never rejects.
 */
export async function sendEmail(env, payload, { label = "email" } = {}) {
  if (!env?.RESEND_API_KEY) {
    console.error(`${label}: RESEND_API_KEY is not set, nothing sent`);
    return { ok: false, reason: "no-api-key" };
  }

  let res;
  let body = {};
  try {
    res = await fetch(RESEND_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
    body = await res.json().catch(() => ({}));
  } catch (err) {
    const detail = String(err && err.message ? err.message : err);
    console.error(`${label}: the send threw`, detail);
    await record(env, { label, to: payload?.to, ok: false, detail });
    return { ok: false, reason: "threw", detail };
  }

  if (!res.ok) {
    const detail = `${res.status}${body && body.message ? ` ${body.message}` : ""}`;
    console.error(`${label}: Resend refused the send`, detail);
    await record(env, { label, to: payload?.to, ok: false, detail });
    return { ok: false, reason: "refused", status: res.status, detail };
  }

  const id = body && body.id ? String(body.id) : "";
  await record(env, { label, to: payload?.to, ok: true, id });
  return { ok: true, id };
}

/** First recipient, which is the one these emails always have. */
function firstRecipient(to) {
  if (Array.isArray(to)) return String(to[0] || "");
  return String(to || "");
}

async function record(env, { label, to, ok, id = "", detail = "" }) {
  if (!env?.SITE_DB) return;

  const now = new Date().toISOString();
  const email = firstRecipient(to);

  // A success with no id back from Resend cannot be followed up, so it is
  // written like a failure: something to look at, not something to poll.
  const tracked = ok && id;
  const emailId = tracked ? id : `failed:${now}:${crypto.randomUUID()}`;
  const lastEvent = ok ? (tracked ? "sent" : "sent_untracked") : "send_failed";
  const events = tracked
    ? "[]"
    : JSON.stringify([{ type: lastEvent, timestamp: now, label, detail }]);

  try {
    await env.SITE_DB.prepare(
      // The same guard campaign-stats uses: a snapshot never overwrites a
      // row the webhook has already filled in.
      `INSERT INTO resend_events (emailId, email, last_event, events, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(emailId) DO UPDATE SET
         last_event = excluded.last_event,
         updated_at = excluded.updated_at
       WHERE resend_events.events = '[]'`
    )
      .bind(emailId, email, lastEvent, events, now)
      .run();
  } catch (err) {
    // The record is a nicety; the email was the point.
    console.error(`${label}: could not record the send`, String(err));
  }
}
