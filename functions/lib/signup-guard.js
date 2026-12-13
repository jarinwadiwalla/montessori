// Keeps programs off the newsletter list.
//
// On 12 December 2026 a bot signed ten strangers up through the footer form,
// and each of them was sent a welcome email they never asked for. Three
// checks, none of which a person notices:
//
//   1. `website` is a field people cannot see. Bots fill in every field.
//   2. `elapsed` is how long the page had been open, in milliseconds. The
//      forms send it; a script posting straight to the API does not, and a
//      bot driving a browser submits sooner than anyone can type.
//   3. One connection can add only a few people an hour. The address is
//      stored as a keyed hash, in its own table, for a day at most.

const MIN_ELAPSED_MS = 3000;
const MAX_PER_HOUR = 5;
const HOUR_MS = 60 * 60 * 1000;

const CREATE_SQL =
  `CREATE TABLE IF NOT EXISTS signup_attempts (visitor TEXT NOT NULL, created_at TEXT NOT NULL)`;

async function visitorKey(env, request) {
  const ip = request.headers?.get("CF-Connecting-IP");
  if (!ip || !env.UNSUBSCRIBE_SECRET) return "";
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw", enc.encode(env.UNSUBSCRIBE_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(`signup|${ip}`));
  return [...new Uint8Array(sig)].slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Returns a Response to send back when a sign-up should go no further, or
 * null to carry on. Call it before anything is saved or emailed.
 */
export async function guardSignup(env, request, body) {
  // Answer as though it worked, so the bot learns nothing.
  if (String(body.website || "").trim()) return Response.json({ success: true });

  // A person can hit these two by accident, so say what to do next.
  const elapsed = Number(body.elapsed);
  if (!body.elapsed || !Number.isFinite(elapsed)) {
    return Response.json({ error: "Please refresh the page and try again." }, { status: 400 });
  }
  if (elapsed < MIN_ELAPSED_MS) {
    return Response.json({ error: "That was quick! Please press Subscribe once more." }, { status: 400 });
  }

  // Best effort: a fault in the counter must not turn real people away.
  try {
    const visitor = await visitorKey(env, request);
    if (!visitor) return null;
    const db = env.SITE_DB;
    const now = Date.now();
    await db.prepare(CREATE_SQL).run();
    await db.prepare("DELETE FROM signup_attempts WHERE created_at < ?")
      .bind(new Date(now - 24 * HOUR_MS).toISOString()).run();
    const recent = await db.prepare(
      "SELECT COUNT(*) AS n FROM signup_attempts WHERE visitor = ? AND created_at > ?"
    ).bind(visitor, new Date(now - HOUR_MS).toISOString()).first();
    if ((recent?.n || 0) >= MAX_PER_HOUR) {
      return Response.json({ error: "Too many sign-ups from here. Please try again later." }, { status: 429 });
    }
    await db.prepare("INSERT INTO signup_attempts (visitor, created_at) VALUES (?, ?)")
      .bind(visitor, new Date(now).toISOString()).run();
  } catch (err) {
    console.error("signup guard: counter unavailable", err);
  }
  return null;
}
