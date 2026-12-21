// The send helper, against real SQL and a stubbed Resend.
//
// The point of this file is the thing that used to be impossible: after a
// send, being able to answer "did that go?" from the database alone.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createDb, stubFetch } from "./helpers/d1.mjs";
import { sendEmail } from "../functions/lib/send-email.js";

const PAYLOAD = {
  from: "The Montessori Adolescent Collective <newsletter@montessoriforadolescents.com>",
  to: ["regina@example.org"],
  subject: "Welcome to the Montessori Adolescent Collective",
  html: "<p>Welcome Regina, you're in.</p>",
};

const rows = (db) => db.raw.prepare("SELECT * FROM resend_events").all();

test("a send Resend accepts is recorded under Resend's own id", async (t) => {
  const SITE_DB = createDb();
  const calls = stubFetch(t, () => ({ status: 200, json: { id: "re_abc123" } }));

  const out = await sendEmail({ SITE_DB, RESEND_API_KEY: "re_test" }, PAYLOAD, {
    label: "member-welcome",
  });
  assert.deepEqual(out, { ok: true, id: "re_abc123" });
  assert.equal(calls.length, 1);

  const [row] = rows(SITE_DB);
  assert.equal(row.emailId, "re_abc123");
  assert.equal(row.email, "regina@example.org");
  assert.equal(row.last_event, "sent");
  assert.equal(row.events, "[]", "an empty list is the snapshot shape stats can refresh");
});

test("a send Resend refuses is recorded, with the reason, and does not throw", async (t) => {
  const SITE_DB = createDb();
  stubFetch(t, () => ({ status: 422, json: { message: "domain is not verified" } }));

  const out = await sendEmail({ SITE_DB, RESEND_API_KEY: "re_test" }, PAYLOAD, {
    label: "member-welcome",
  });
  assert.equal(out.ok, false);
  assert.equal(out.reason, "refused");
  assert.equal(out.status, 422);

  const [row] = rows(SITE_DB);
  assert.match(row.emailId, /^failed:/, "no Resend id to file it under");
  assert.equal(row.email, "regina@example.org");
  assert.equal(row.last_event, "send_failed");
  const events = JSON.parse(row.events);
  assert.equal(events[0].label, "member-welcome");
  assert.match(events[0].detail, /422/);
  assert.match(events[0].detail, /domain is not verified/);
});

test("a send that throws is recorded too", async (t) => {
  const SITE_DB = createDb();
  const original = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error("network unreachable");
  };
  t.after(() => {
    globalThis.fetch = original;
  });

  const out = await sendEmail({ SITE_DB, RESEND_API_KEY: "re_test" }, PAYLOAD, {
    label: "member-welcome",
  });
  assert.equal(out.ok, false);
  assert.equal(out.reason, "threw");

  const [row] = rows(SITE_DB);
  assert.equal(row.last_event, "send_failed");
  assert.match(JSON.parse(row.events)[0].detail, /network unreachable/);
});

test("with no API key nothing is sent, and it says so rather than throwing", async (t) => {
  const SITE_DB = createDb();
  const calls = stubFetch(t, () => ({ status: 200, json: {} }));

  const out = await sendEmail({ SITE_DB }, PAYLOAD, { label: "member-welcome" });
  assert.deepEqual(out, { ok: false, reason: "no-api-key" });
  assert.equal(calls.length, 0, "no key means no call at all");
  assert.equal(rows(SITE_DB).length, 0);
});

test("what the webhook already knows is never overwritten by a later send record", async (t) => {
  const SITE_DB = createDb();
  stubFetch(t, () => ({ status: 200, json: { id: "re_abc123" } }));

  // The webhook got there first, with the richer answer.
  SITE_DB.raw
    .prepare(
      `INSERT INTO resend_events (emailId, email, last_event, events, updated_at)
       VALUES ('re_abc123', 'regina@example.org', 'delivered',
               '[{"type":"delivered","timestamp":"2026-12-21T02:00:30.000Z"}]',
               '2026-12-21T02:00:30.000Z')`
    )
    .run();

  await sendEmail({ SITE_DB, RESEND_API_KEY: "re_test" }, PAYLOAD, { label: "member-welcome" });

  const [row] = rows(SITE_DB);
  assert.equal(row.last_event, "delivered", "'sent' must not demote 'delivered'");
  assert.match(row.events, /delivered/);
  assert.equal(rows(SITE_DB).length, 1, "and no second row for the same email");
});

test("an accepted send with no id back is filed as something to look at, not poll", async (t) => {
  const SITE_DB = createDb();
  stubFetch(t, () => ({ status: 200, json: {} }));

  const out = await sendEmail({ SITE_DB, RESEND_API_KEY: "re_test" }, PAYLOAD, {
    label: "member-welcome",
  });
  assert.deepEqual(out, { ok: true, id: "" });

  const [row] = rows(SITE_DB);
  assert.equal(row.last_event, "sent_untracked");
  assert.notEqual(row.events, "[]", "nothing to ask Resend about later");
});

test("a database that will not take the record does not lose the email", async (t) => {
  stubFetch(t, () => ({ status: 200, json: { id: "re_abc123" } }));
  const broken = {
    prepare() {
      throw new Error("no such table: resend_events");
    },
  };
  const out = await sendEmail({ SITE_DB: broken, RESEND_API_KEY: "re_test" }, PAYLOAD, {
    label: "member-welcome",
  });
  assert.deepEqual(out, { ok: true, id: "re_abc123" }, "the send still counts as sent");
});
