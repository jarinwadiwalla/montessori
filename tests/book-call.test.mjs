// The booking endpoint, against real SQL and a stubbed Resend.
//
// The thing worth protecting here is that a booked call reaches both
// calendars. A confirmation email alone is the likeliest way to lose a real
// call: it is read once, filed, and the day arrives with nobody in the room.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createDb, stubFetch } from "./helpers/d1.mjs";
import { onRequestPost, onRequestGet } from "../functions/api/book-call.js";

const MEET = "https://meet.google.com/qrs-tuvw-xyz";

// Three weeks out, on the hour: far enough that the reminders are the point.
function futureSlot() {
  const d = new Date(Date.now() + 21 * 86400000);
  d.setUTCMinutes(0, 0, 0);
  return d;
}

function booking(slot, over = {}) {
  return {
    name: "Alice Nakamura",
    email: "alice@example.org",
    phone: "+1 555 0147",
    note: "We open a middle school next autumn; I want to talk about the land.",
    slotIso: slot.toISOString(),
    slotVisitor: "Friday at 9:00 AM (America/Los_Angeles)",
    slotHost: "Friday at 1:00 AM",
    visitorTz: "America/Los_Angeles",
    about: "School Consulting",
    ...over,
  };
}

const post = (env, body) => onRequestPost({ env, request: { json: async () => body } });
const ics = (msg) =>
  Buffer.from(msg.attachments[0].content, "base64").toString("utf8").replace(/\r\n /g, "");
const to = (calls, address) =>
  calls.map((c) => JSON.parse(c.init.body)).find((m) => m.to.includes(address));

test("a booked call is saved, and both sides are emailed an invite", async (t) => {
  const SITE_DB = createDb();
  const calls = stubFetch(t, () => ({ status: 200, json: { id: "re_1" } }));
  const slot = futureSlot();

  const res = await post({ SITE_DB, RESEND_API_KEY: "re_test", MEET_LINK: MEET }, booking(slot));
  assert.deepEqual(await res.json(), { ok: true, emailed: true });

  const row = SITE_DB.raw.prepare("SELECT * FROM call_bookings").get();
  assert.equal(row.email, "alice@example.org");
  assert.equal(row.status, "booked");

  assert.equal(calls.length, 2, "one email each, no retry needed");
  for (const address of ["jarin.wadiwalla@gmail.com", "alice@example.org"]) {
    const msg = to(calls, address);
    assert.ok(msg, `nothing sent to ${address}`);
    assert.match(msg.html, /Put it in your calendar:/);
    assert.match(msg.html, /calendar\.google\.com\/calendar\/render/);
    assert.equal(msg.attachments.length, 1);
    assert.match(msg.attachments[0].filename, /^school-consulting-call-\d{4}-\d{2}-\d{2}\.ics$/);
    assert.match(ics(msg), /^BEGIN:VCALENDAR\r\n/);
    assert.match(ics(msg), /TRIGGER:-P1D/);
    assert.match(ics(msg), /TRIGGER:-PT1H/);
  }
});

test("the two invites are one meeting, told to each side in its own words", async (t) => {
  const SITE_DB = createDb();
  const calls = stubFetch(t, () => ({ status: 200, json: {} }));
  await post({ SITE_DB, RESEND_API_KEY: "re_test", MEET_LINK: MEET }, booking(futureSlot()));

  const hers = ics(to(calls, "jarin.wadiwalla@gmail.com"));
  const theirs = ics(to(calls, "alice@example.org"));

  const uid = (f) => f.match(/UID:([^\r\n]+)/)[1];
  assert.equal(uid(hers), uid(theirs), "one UID, so a later update replaces rather than doubles");

  assert.match(hers, /SUMMARY:School Consulting call: Alice Nakamura/);
  assert.match(hers, /Email: alice@example\.org/);
  assert.match(hers, /talk about the land/);

  assert.match(theirs, /SUMMARY:School Consulting call with Montessori for Adolescents/);
  assert.ok(!theirs.includes("alice@example.org"), "their own address is not read back to them");
  assert.ok(!/jarin/i.test(theirs), "and Jarin's personal address is not in it");
});

test("if Resend will not take the attachment, the confirmation still goes out", async (t) => {
  const SITE_DB = createDb();
  const calls = stubFetch(t, (url, init) =>
    JSON.parse(init.body).attachments
      ? { status: 422, json: { message: "attachment refused" } }
      : { status: 200, json: {} }
  );

  const res = await post({ SITE_DB, RESEND_API_KEY: "re_test", MEET_LINK: MEET }, booking(futureSlot()));
  assert.deepEqual(await res.json(), { ok: true, emailed: true });

  const plain = calls.map((c) => JSON.parse(c.init.body)).filter((m) => !m.attachments);
  assert.equal(plain.length, 2, "both sides still heard, once each");
  for (const msg of plain) assert.match(msg.html, /Put it in your calendar:/);
});

test("with no Meet link configured, the invite still books the half hour", async (t) => {
  const SITE_DB = createDb();
  const calls = stubFetch(t, () => ({ status: 200, json: {} }));
  await post({ SITE_DB, RESEND_API_KEY: "re_test", MEET_LINK: "" }, booking(futureSlot()));

  const theirs = ics(to(calls, "alice@example.org"));
  assert.match(theirs, /LOCATION:Google Meet/);
  assert.match(theirs, /link will be emailed before the call/);
  const [, start, end] = theirs.match(/DTSTART:(\d{8}T\d{6}Z)[\s\S]*?DTEND:(\d{8}T\d{6}Z)/);
  assert.notEqual(start, end, "the call has a length");
});

test("a slot taken is a slot gone, and the loser is told so", async (t) => {
  const SITE_DB = createDb();
  stubFetch(t, () => ({ status: 200, json: {} }));
  const slot = futureSlot();
  const env = { SITE_DB, RESEND_API_KEY: "re_test", MEET_LINK: MEET };

  assert.equal((await post(env, booking(slot))).status, 200);
  const second = await post(env, booking(slot, { name: "Bo Lindqvist", email: "bo@example.net" }));
  assert.equal(second.status, 409);
  assert.equal(SITE_DB.raw.prepare("SELECT COUNT(*) AS n FROM call_bookings").get().n, 1);

  const { taken } = await (await onRequestGet({ env })).json();
  assert.deepEqual(taken, [slot.toISOString()], "the picker greys it out");
});

test("a booking with no email key is still held, and says it was not emailed", async (t) => {
  const SITE_DB = createDb();
  stubFetch(t, () => ({ status: 200, json: {} }));
  const res = await post({ SITE_DB, MEET_LINK: MEET }, booking(futureSlot()));
  assert.deepEqual(await res.json(), { ok: true, emailed: false });
  assert.equal(SITE_DB.raw.prepare("SELECT COUNT(*) AS n FROM call_bookings").get().n, 1);
});
