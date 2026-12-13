// The newsletter form: people get through, programs do not.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createDb, stubFetch } from "./helpers/d1.mjs";
import { onRequestPost } from "../functions/api/subscribe.js";

const PERSON = { firstName: "Ana", email: "ana@example.com", website: "", elapsed: 9000 };

function setup(t) {
  const sent = stubFetch(t, () => ({ status: 200, json: { id: "re_1" } }));
  const env = { SITE_DB: createDb(), RESEND_API_KEY: "re_test", UNSUBSCRIBE_SECRET: "s" };
  const post = async (body, ip = "203.0.113.7") => {
    const waiting = [];
    const res = await onRequestPost({
      env,
      waitUntil: (p) => waiting.push(p),
      request: new Request("https://example.com/api/subscribe", {
        method: "POST", headers: { "CF-Connecting-IP": ip }, body: JSON.stringify(body),
      }),
    });
    await Promise.all(waiting);
    return { status: res.status, data: await res.json() };
  };
  const count = () => env.SITE_DB.raw.prepare("SELECT COUNT(*) AS n FROM subscribers").get().n;
  return { env, post, count, sent };
}

test("a person is added and welcomed", async (t) => {
  const { post, count, sent } = setup(t);
  assert.deepEqual((await post(PERSON)).data.success, true);
  assert.equal(count(), 1);
  assert.equal(sent.length, 1);
});

test("a filled trap looks like success but saves and sends nothing", async (t) => {
  const { post, count, sent } = setup(t);
  const { status, data } = await post({ ...PERSON, website: "https://spam.example" });
  assert.equal(status, 200);
  assert.equal(data.success, true);
  assert.equal(count(), 0);
  assert.equal(sent.length, 0);
});

test("a script posting straight to the API, or submitting instantly, is refused", async (t) => {
  const { post, count, sent } = setup(t);
  assert.equal((await post({ firstName: "Marcel", email: "x@example.com" })).status, 400);
  assert.equal((await post({ ...PERSON, elapsed: 400 })).status, 400);
  assert.equal((await post({ ...PERSON, elapsed: "soon" })).status, 400);
  assert.equal(count(), 0);
  assert.equal(sent.length, 0);
});

test("one connection can add five an hour; others are unaffected; no address is stored", async (t) => {
  const { env, post, count } = setup(t);
  for (let i = 0; i < 5; i++) assert.equal((await post({ ...PERSON, email: `p${i}@example.com` })).status, 200);
  assert.equal((await post({ ...PERSON, email: "p6@example.com" })).status, 429);
  assert.equal(count(), 5);
  assert.equal((await post({ ...PERSON, email: "p7@example.com" }, "198.51.100.2")).status, 200);
  const rows = JSON.stringify(env.SITE_DB.raw.prepare("SELECT * FROM signup_attempts").all());
  assert.ok(!rows.includes("203.0.113.7"));
});
