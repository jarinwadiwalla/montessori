// Meeting invites with Yes / No buttons: the per-member links put in at
// send time, the confirm page's API, the note to Jarin, and Guru's list.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createDb, stubFetch } from "./helpers/d1.mjs";
import { hashToken } from "../functions/lib/community-auth.js";
import { fillRsvpTags, rsvpToken } from "../functions/lib/event-rsvp.js";
import { onRequestGet as linkGet, onRequestPost as linkPost } from "../functions/api/community/rsvp-link.js";
import { onRequestDelete as portalNo, onRequestPost as portalYes } from "../functions/api/community/rsvp.js";
import { onRequestGet as adminRsvps } from "../functions/api/community/admin-event-rsvps.js";
import { onRequestPost as newsletterSend } from "../functions/api/newsletter-send.js";

const SITE = "https://montessoriforadolescents.com";
const SECRET = "unsub-secret";

async function setup({ capacity = 0 } = {}) {
  const db = createDb();
  const env = {
    SITE_DB: db,
    RESEND_API_KEY: "re_test",
    ADMIN_EMAIL: "jarin@example.com",
    ADMIN_TOKEN: "admin",
    UNSUBSCRIBE_SECRET: SECRET,
  };
  const now = new Date().toISOString();
  const soon = new Date(Date.now() + 7 * 86400000).toISOString();
  for (const [id, email, name] of [
    ["mem_ana", "ana@example.com", "Ana Silva"],
    ["mem_ben", "ben@example.com", "Ben Okoro"],
  ]) {
    db.raw
      .prepare("INSERT INTO community_members (id, email, name, role, status, joined_at) VALUES (?,?,?, 'member', 'active', ?)")
      .run(id, email, name, now);
  }
  db.raw
    .prepare("INSERT INTO community_sessions (token_hash, member_id, created_at, expires_at) VALUES (?,?,?,?)")
    .run(await hashToken("tok-ana"), "mem_ana", now, soon);
  db.raw
    .prepare(
      `INSERT INTO community_events (id, kind, title, description, starts_at, timezone_note, location, link, capacity, status, created_at, updated_at)
       VALUES ('evt_1','gathering','Monthly Meeting','', ?, '9pm Malaysia', 'Online', 'https://meet.example/abc', ?, 'visible', ?, ?)`
    )
    .run(soon, capacity, now, now);
  return env;
}

function resend(t) {
  return stubFetch(t, (url) =>
    url.startsWith("https://api.resend.com/emails") ? { json: { id: "e", data: [{ id: "e1" }] } } : undefined
  );
}

const sentTo = (calls, who) =>
  calls.filter((c) => {
    const body = JSON.parse(c.init.body);
    return (Array.isArray(body) ? body : [body]).some((m) => m.to.includes(who));
  });

async function linkFor(memberId, answer = "yes") {
  return { e: "evt_1", m: memberId, t: await rsvpToken(SECRET, "evt_1", memberId), a: answer };
}

function post(env, body) {
  return { env, request: new Request(`${SITE}/api/community/rsvp-link`, { method: "POST", body: JSON.stringify(body) }) };
}

test("send time: each member gets their own signed Yes and No links", async () => {
  const env = await setup();
  const html = '<a href="{{rsvpYesUrl:evt_1}}">Yes</a> <a href="{{rsvpNoUrl:evt_1}}">No</a>';
  const out = await fillRsvpTags(env, html, "ANA@example.com");
  const urls = [...out.matchAll(/href="([^"]+)"/g)].map((m) => new URL(m[1].replace(/&amp;/g, "&")));
  assert.equal(urls.length, 2);
  for (const [u, a] of [[urls[0], "yes"], [urls[1], "no"]]) {
    assert.equal(u.pathname, "/collective/rsvp/");
    assert.equal(u.searchParams.get("m"), "mem_ana");
    assert.equal(u.searchParams.get("a"), a);
    assert.equal(u.searchParams.get("t"), await rsvpToken(SECRET, "evt_1", "mem_ana"));
  }
  assert.ok(!out.includes("ana@example.com"), "no email address in the link");

  // Not a member, or no secret: the Meetings page, never a broken link.
  assert.equal(await fillRsvpTags(env, "{{rsvpYesUrl:evt_1}}", "stranger@example.com"), `${SITE}/collective/meetings/`);
  assert.equal(
    await fillRsvpTags({ ...env, UNSUBSCRIBE_SECRET: "" }, "{{rsvpNoUrl:evt_1}}", "ana@example.com"),
    `${SITE}/collective/meetings/`
  );
  assert.equal(await fillRsvpTags(env, "no tags here", "ana@example.com"), "no tags here");
});

test("the bulk email tool fills the links per member for a Collective send", async (t) => {
  const env = await setup();
  const calls = resend(t);
  const res = await newsletterSend({
    env,
    request: new Request(`${SITE}/api/newsletter-send`, {
      method: "POST",
      headers: { "X-Admin-Token": "admin", "Content-Type": "application/json" },
      body: JSON.stringify({ subject: "Will you join us?", htmlBody: '<a href="{{rsvpYesUrl:evt_1}}">Yes</a>', tier: "collective" }),
    }),
  });
  assert.equal(res.status, 200);
  const batch = JSON.parse(calls.find((c) => c.url.endsWith("/emails/batch")).init.body);
  assert.equal(batch.length, 2);
  for (const email of batch) {
    const memberId = email.to[0] === "ana@example.com" ? "mem_ana" : "mem_ben";
    assert.ok(email.html.includes(`m=${memberId}`), `${email.to[0]} gets their own link`);
    assert.ok(!email.html.includes("{{rsvp"), "no tag left behind");
    assert.ok(email.text.includes(`m=${memberId}`), "plain-text version too");
  }
});

test("opening the link records nothing; tapping Yes records it and tells Jarin", async (t) => {
  const env = await setup();
  const calls = resend(t);
  const link = await linkFor("mem_ana");

  const view = await linkGet({ env, request: new Request(`${SITE}/api/community/rsvp-link?${new URLSearchParams(link)}`) });
  const seen = await view.json();
  assert.equal(seen.event.title, "Monthly Meeting");
  assert.equal(seen.first_name, "Ana");
  assert.equal(seen.answer, "");
  assert.equal(calls.length, 0, "a visit (or an email scanner) changes nothing");

  const res = await linkPost(post(env, link));
  assert.equal(res.status, 200);
  const toJarin = sentTo(calls, "jarin@example.com");
  assert.equal(toJarin.length, 1);
  const note = JSON.parse(toJarin[0].init.body);
  assert.match(note.subject, /Ana Silva said Yes to Monthly Meeting/);
  assert.match(note.html, /1<\/strong> coming, <strong>0<\/strong> can't make it/);
  assert.equal(sentTo(calls, "ana@example.com").length, 1, "Ana gets her confirmation");

  // Tapping again does not email anyone twice.
  await linkPost(post(env, link));
  assert.equal(sentTo(calls, "jarin@example.com").length, 1);
});

test("changing to No moves the answer and Guru shows both lists", async (t) => {
  const env = await setup();
  const calls = resend(t);
  await linkPost(post(env, await linkFor("mem_ana", "yes")));
  await linkPost(post(env, await linkFor("mem_ben", "no")));
  await linkPost(post(env, await linkFor("mem_ana", "no")));

  const last = JSON.parse(sentTo(calls, "jarin@example.com").at(-1).init.body);
  assert.match(last.subject, /Ana Silva said No/);
  assert.match(last.html, /changed from Yes/);
  assert.equal(sentTo(calls, "ben@example.com").length, 0, "no confirmation for a No");

  const res = await adminRsvps({
    env,
    request: new Request(`${SITE}/api/community/admin-event-rsvps?event_id=evt_1`, { headers: { "X-Admin-Token": "admin" } }),
  });
  const data = await res.json();
  assert.equal(data.count, 0);
  assert.equal(data.declined_count, 2);
  assert.deepEqual(data.declined.map((d) => d.name).sort(), ["Ana Silva", "Ben Okoro"]);
});

test("a tampered or borrowed link is refused", async () => {
  const env = await setup();
  const anaToken = (await linkFor("mem_ana")).t;
  const res = await linkPost(post(env, { e: "evt_1", m: "mem_ben", t: anaToken, a: "yes" }));
  assert.equal(res.status, 403);
  const view = await linkGet({ env, request: new Request(`${SITE}/api/community/rsvp-link?e=evt_1&m=mem_ana&t=nope`) });
  assert.equal(view.status, 403);
  const { results } = await env.SITE_DB.prepare("SELECT * FROM community_event_rsvps").all();
  assert.equal(results.length, 0);
});

test("a full meeting turns away a new Yes", async (t) => {
  const env = await setup({ capacity: 1 });
  resend(t);
  assert.equal((await linkPost(post(env, await linkFor("mem_ben")))).status, 200);
  assert.equal((await linkPost(post(env, await linkFor("mem_ana")))).status, 409);
});

test("portal: I'm coming, then taking it back, both reach Jarin and Guru", async (t) => {
  const env = await setup();
  const calls = resend(t);
  const req = (method) => ({
    env,
    request: new Request(`${SITE}/api/community/rsvp`, {
      method,
      headers: { Cookie: "apc_session=tok-ana", "Content-Type": "application/json" },
      body: JSON.stringify({ event_id: "evt_1" }),
    }),
  });
  assert.equal((await portalYes(req("POST"))).status, 200);
  assert.equal((await portalNo(req("DELETE"))).status, 200);
  const notes = sentTo(calls, "jarin@example.com").map((c) => JSON.parse(c.init.body).subject);
  assert.equal(notes.length, 2);
  assert.match(notes[1], /said No/);
  const declined = await env.SITE_DB.prepare("SELECT member_id FROM community_event_declines").all();
  assert.deepEqual(declined.results.map((r) => r.member_id), ["mem_ana"]);
});

// Applied to the db helper's schema list, so this catches the file going missing.
test("schema: the declines table is additive", async () => {
  const { readFileSync } = await import("node:fs");
  const sql = readFileSync(new URL("../schema/event-declines.sql", import.meta.url), "utf8");
  assert.match(sql, /CREATE TABLE IF NOT EXISTS community_event_declines/);
  assert.doesNotMatch(sql, /\b(DROP|ALTER|DELETE)\b/i);
});
