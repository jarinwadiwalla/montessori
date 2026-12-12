// Every automatic email shares the clay layout, and nothing purple is left.

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { EMAIL_TEMPLATES, dress, getTemplate, renderTemplate, templateLook } from "../functions/lib/email-templates.js";

const PURPLE = /#3f265b|#6b5b7d|#9b6fd0/i;
const noRows = { SITE_DB: { prepare: () => ({ bind: () => ({ first: async () => null }) }) } };
const saved = (row) => ({ SITE_DB: { prepare: () => ({ bind: () => ({ first: async () => row }) }) } });

test("every built-in email is dressed in clay with no blanks left over", async () => {
  for (const [key, def] of Object.entries(EMAIL_TEMPLATES)) {
    const vars = Object.fromEntries(def.vars.map((v) => [v, `x-${v}`]));
    const { html } = renderTemplate(await getTemplate(noRows, key), vars);
    assert.equal(html.match(/<html/g).length, 1, key);
    assert.match(html, /#d0905b/, key);
    assert.doesNotMatch(html, PURPLE, key);
    assert.doesNotMatch(html, /\{\{|undefined|\$\{/, key);
    for (const [, file] of html.matchAll(/src="https:\/\/montessoriforadolescents\.com(\/[^"]+)"/g)) {
      assert.ok(existsSync(new URL(`../public${file}`, import.meta.url)), `${key}: ${file}`);
    }
  }
});

test("the newsletter welcome greets by name and can be left", async () => {
  const { html } = renderTemplate(await getTemplate(noRows, "subscriber-welcome"), {
    welcome_word: "Welcome back", first_name: "<b>Ana", unsub_url: "https://example.com/u?a=1&b=2", site: "https://example.com",
  });
  assert.match(html, /Welcome back, &lt;b&gt;Ana!<\/h1>/);
  assert.match(html, /href="https:\/\/example\.com\/u\?a=1&amp;b=2"[^>]*>Unsubscribe/);
});

test("an edited email keeps its words and loses the old purple", async () => {
  const env = saved({ subject: "Hi", html: '<div style="color:#3F265B;">My own words</div>' });
  const { html } = renderTemplate(await getTemplate(env, "member-login-link"));
  assert.match(html, /My own words/);
  assert.match(html, />Hi<\/h1>/);
  assert.doesNotMatch(html, PURPLE);
});

test("an edited email that is a whole page is sent as saved", () => {
  const page = "<!DOCTYPE html><html><body>Mine</body></html>";
  assert.equal(dress(page, "Hi", templateLook("subscriber-welcome")), page);
});
