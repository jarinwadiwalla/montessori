// The email form in front of Resources page downloads.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createDb } from "./helpers/d1.mjs";
import { onRequestPost as signup } from "../functions/api/resource-signup.js";
import { onRequestGet as analyticsGet } from "../functions/api/analytics.js";

const SITE = "https://montessoriforadolescents.com";
const FILE = "/downloads/family-guidelines-todays-digital-world.pdf";
const post = (env, body) =>
  signup({
    env,
    request: new Request(SITE + "/api/resource-signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  });
const sub = (db, email) => db.raw.prepare("SELECT * FROM subscribers WHERE email = ?").get(email);
const downloads = (db) => db.raw.prepare("SELECT * FROM resource_downloads").all();

test("a new person joins Subscribers in the Downloads group, and the file is recorded", async () => {
  const db = createDb();
  const res = await post({ SITE_DB: db }, { firstName: "Ana", email: " Ana@Example.com ", file: FILE });
  assert.equal(res.status, 200);
  const s = sub(db, "ana@example.com");
  assert.equal(s.tier, "downloads");
  assert.equal(s.firstName, "Ana");
  assert.equal(s.unsubscribed, 0);
  assert.equal(downloads(db)[0].file, FILE);
});

test("an existing donor keeps their group; someone who unsubscribed is back on the list", async () => {
  const db = createDb();
  db.raw.exec(`INSERT INTO subscribers (email, firstName, subscribedAt, tier) VALUES ('d@x.com', 'Dee', '2026-01-01', 'donor')`);
  db.raw.exec(`INSERT INTO subscribers (email, firstName, subscribedAt, tier, unsubscribed) VALUES ('u@x.com', '', '2026-01-01', 'subscriber', 1)`);
  await post({ SITE_DB: db }, { firstName: "Dee", email: "d@x.com", file: FILE });
  await post({ SITE_DB: db }, { firstName: "Uma", email: "u@x.com", file: FILE });
  assert.equal(sub(db, "d@x.com").tier, "donor");
  assert.equal(sub(db, "u@x.com").unsubscribed, 0);
  assert.equal(sub(db, "u@x.com").tier, "subscriber");
  assert.equal(sub(db, "u@x.com").firstName, "Uma");
  assert.equal(downloads(db).length, 2);
});

test("bad input is refused, and the bot trap stores nothing", async () => {
  const db = createDb();
  assert.equal((await post({ SITE_DB: db }, { firstName: "A", email: "nope", file: FILE })).status, 400);
  assert.equal((await post({ SITE_DB: db }, { firstName: "", email: "a@b.co", file: FILE })).status, 400);
  assert.equal((await post({ SITE_DB: db }, { firstName: "A", email: "a@b.co", file: "https://evil.example/x" })).status, 400);
  const trap = await post({ SITE_DB: db }, { firstName: "A", email: "bot@b.co", file: FILE, website: "spam.com" });
  assert.equal(trap.status, 200);
  assert.equal(sub(db, "bot@b.co"), undefined);
});

test("a repeat download is logged for people on the list, and never adds anyone", async () => {
  const db = createDb();
  await post({ SITE_DB: db }, { firstName: "Ana", email: "ana@example.com", file: FILE });
  await post({ SITE_DB: db }, { email: "ana@example.com", file: "/downloads/other.pdf", repeat: true });
  await post({ SITE_DB: db }, { email: "stranger@example.com", file: FILE, repeat: true });
  assert.equal(downloads(db).length, 2);
  assert.equal(sub(db, "stranger@example.com"), undefined);
});

test("Guru's Analytics lists the sign-ups with names", async () => {
  const db = createDb();
  await post({ SITE_DB: db }, { firstName: "Ana", email: "ana@example.com", file: FILE });
  const res = await analyticsGet({
    env: { SITE_DB: db, ADMIN_TOKEN: "t" },
    request: new Request(SITE + "/api/analytics?days=7", { headers: { "X-Admin-Token": "t" } }),
  });
  const data = await res.json();
  assert.equal(data.signups.length, 1);
  assert.equal(data.signups[0].firstName, "Ana");
  assert.equal(data.signups[0].tier, "downloads");
});
