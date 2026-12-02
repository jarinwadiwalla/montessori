// Private messages in the Collective: an admin (Jarin) writing to one
// member, the member seeing it, and the notification email.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createDb, applySchema, stubFetch } from "./helpers/d1.mjs";
import { hashToken } from "../functions/lib/community-auth.js";
import {
  conversationLink,
  shouldEmailRecipient,
} from "../functions/lib/community-messages.js";
import {
  onRequestGet as messagesGet,
  onRequestPost as messagesPost,
  onRequestPut as messagesPut,
} from "../functions/api/community/messages.js";
import { safeNext, loginUrlFor, rememberNext, takeNext } from "../src/lib/collective-next.js";

const SITE = "https://montessoriforadolescents.com";

async function setup() {
  const db = createDb();
  applySchema(db.raw, "messages.sql");
  const env = { SITE_DB: db, RESEND_API_KEY: "re_test" };
  const now = new Date().toISOString();
  const later = new Date(Date.now() + 30 * 86400000).toISOString();
  const people = [
    ["mem_admin", "admin@example.com", "Jarin Wadiwalla", "admin", "tok-admin"],
    ["mem_ana", "ana@example.com", "Ana Silva", "member", "tok-ana"],
    ["mem_ben", "ben@example.com", "Ben Okoro", "member", "tok-ben"],
  ];
  for (const [id, email, name, role, token] of people) {
    db.raw
      .prepare("INSERT INTO community_members (id, email, name, role, status, joined_at) VALUES (?,?,?,?, 'active', ?)")
      .run(id, email, name, role, now);
    db.raw
      .prepare("INSERT INTO community_sessions (token_hash, member_id, created_at, expires_at) VALUES (?,?,?,?)")
      .run(await hashToken(token), id, now, later);
  }
  return env;
}

function ctx(env, token, { method = "GET", query = "", body } = {}) {
  const pending = [];
  return {
    env,
    pending,
    waitUntil: (p) => pending.push(p),
    request: new Request(`${SITE}/api/community/messages${query}`, {
      method,
      headers: { Cookie: `apc_session=${token}`, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    }),
  };
}

async function send(env, token, to, text) {
  const c = ctx(env, token, { method: "POST", body: { to, body: text } });
  const res = await messagesPost(c);
  await Promise.all(c.pending);
  return { res, data: await res.json() };
}

function resendCalls(t) {
  return stubFetch(t, (url) => (url === "https://api.resend.com/emails" ? { json: { id: "e" } } : undefined));
}

test("admin sends a private message; only that member can read it", async (t) => {
  const env = await setup();
  resendCalls(t);

  const { res, data } = await send(env, "tok-admin", "mem_ana", "Hello Ana, a quick note just for you.");
  assert.equal(res.status, 200);
  assert.ok(data.conversation_id);

  // Ana sees it, unread, in her list.
  const list = await (await messagesGet(ctx(env, "tok-ana"))).json();
  assert.equal(list.conversations.length, 1);
  assert.equal(list.conversations[0].with.name, "Jarin Wadiwalla");
  assert.equal(list.conversations[0].unread, true);

  // Opening the emailed link's conversation shows the message and marks it read.
  const thread = await (await messagesGet(ctx(env, "tok-ana", { query: `?conversation=${data.conversation_id}` }))).json();
  assert.equal(thread.messages.length, 1);
  assert.equal(thread.messages[0].body, "Hello Ana, a quick note just for you.");
  assert.equal(thread.messages[0].mine, false);
  const after = await (await messagesGet(ctx(env, "tok-ana"))).json();
  assert.equal(after.conversations[0].unread, false);

  // Another member cannot open it.
  const ben = await messagesGet(ctx(env, "tok-ben", { query: `?conversation=${data.conversation_id}` }));
  assert.equal(ben.status, 404);
});

test("every admin message emails the member once, linking straight to the conversation", async (t) => {
  const env = await setup();
  const calls = resendCalls(t);

  const first = await send(env, "tok-admin", "mem_ana", "First note");
  await send(env, "tok-admin", "mem_ana", "Second note, before Ana has read the first");

  assert.equal(calls.length, 2, "one email per message");
  for (const call of calls) {
    const email = JSON.parse(call.init.body);
    assert.deepEqual(email.to, ["ana@example.com"]);
    assert.match(email.subject, /Jarin Wadiwalla/);
    assert.ok(
      email.html.includes(`/collective/messages/?conversation=${first.data.conversation_id}`),
      "button opens the conversation"
    );
  }
});

test("between members, a back-and-forth does not email every line", async (t) => {
  const env = await setup();
  const calls = resendCalls(t);

  await send(env, "tok-ben", "mem_ana", "Hi Ana");
  await send(env, "tok-ben", "mem_ana", "Also, one more thing");
  assert.equal(calls.length, 1);
});

test("a member who muted the sender gets no message and no email", async (t) => {
  const env = await setup();
  const calls = resendCalls(t);

  await messagesPut(ctx(env, "tok-ana", { method: "PUT", body: { action: "mute", member_id: "mem_ben" } }));
  const { res } = await send(env, "tok-ben", "mem_ana", "Hello?");
  assert.equal(res.status, 200);
  assert.equal(calls.length, 0);
  const list = await (await messagesGet(ctx(env, "tok-ana"))).json();
  assert.equal(list.conversations.length, 0);
});

test("a failed email never fails the send", async (t) => {
  const env = await setup();
  stubFetch(t, () => ({ status: 500, json: { message: "down" } }));
  const { res } = await send(env, "tok-admin", "mem_ana", "Still delivered");
  assert.equal(res.status, 200);
});

test("shouldEmailRecipient and conversationLink", () => {
  const read = { member_a: "a", member_b: "b", last_message_at: "2026-01-02", last_sender_id: "a", b_last_read_at: "2026-01-03" };
  const unread = { ...read, b_last_read_at: "2026-01-01" };
  assert.equal(shouldEmailRecipient({ sender: { role: "admin" }, conversation: unread, recipientId: "b" }), true);
  assert.equal(shouldEmailRecipient({ sender: { role: "member" }, conversation: unread, recipientId: "b" }), false);
  assert.equal(shouldEmailRecipient({ sender: { role: "member" }, conversation: read, recipientId: "b" }), true);
  assert.equal(shouldEmailRecipient({ sender: { role: "member" }, conversation: unread, recipientId: "b", isFirst: true }), true);
  assert.equal(conversationLink("conv_1"), `${SITE}/collective/messages/?conversation=conv_1`);
});

test("sign-in returns members to where they were headed, and only inside the Collective", () => {
  assert.equal(safeNext("/collective/messages/?conversation=conv_1"), "/collective/messages/?conversation=conv_1");
  for (const bad of ["https://evil.example/", "//evil.example", "/\\evil", "/collective/login/", "javascript:alert(1)", "/guru/", ""]) {
    assert.equal(safeNext(bad), "", bad);
  }
  assert.equal(
    loginUrlFor("/collective/messages/?conversation=conv_1"),
    "/collective/login/?next=%2Fcollective%2Fmessages%2F%3Fconversation%3Dconv_1"
  );

  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  rememberNext(storage, "/collective/messages/?conversation=conv_1", 1000);
  assert.equal(takeNext(storage, 2000), "/collective/messages/?conversation=conv_1");
  assert.equal(takeNext(storage, 2000), "", "used once");
  rememberNext(storage, "/collective/messages/", 0);
  assert.equal(takeNext(storage, 25 * 3600 * 1000), "", "stale after a day");
});

test("links in messages: web addresses become links, nothing else does", async () => {
  const { linkPieces } = await import("../src/lib/linkify.js");
  const links = (t) => linkPieces(t).filter((p) => p.href).map((p) => p.href);

  assert.deepEqual(
    linkPieces("See https://example.org/page?a=1. Thanks!"),
    [{ text: "See " }, { text: "https://example.org/page?a=1", href: "https://example.org/page?a=1" }, { text: ". Thanks!" }]
  );
  assert.deepEqual(links("try www.example.org, it helps"), ["https://www.example.org"]);
  assert.deepEqual(links("(see http://a.example/x)"), ["http://a.example/x"]);
  assert.deepEqual(links("https://en.wikipedia.org/wiki/Erdkinder_(school)"), ["https://en.wikipedia.org/wiki/Erdkinder_(school)"]);
  assert.deepEqual(links("javascript:alert(1) and data:text/html,hi"), []);
  assert.deepEqual(links("<a href=x>https://ok.example</a>"), ["https://ok.example"]);
  assert.deepEqual(links("just https:// on its own"), []);
  // Every character of the message survives, in order.
  const msg = "Two: https://a.example and www.b.example! Done.";
  assert.equal(linkPieces(msg).map((p) => p.text).join(""), msg);
});
