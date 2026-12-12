// System emails — the transactional messages members and subscribers
// receive. Each has a coded default here; a row in `email_templates`
// (edited from Guru → Newsletter → System emails) overrides it, and
// deleting the row restores the default.
//
// Placeholders are written {{name}} and are replaced by render(). Values
// are HTML-escaped on the way in, so an edited template can't be broken
// (or abused) by what a member typed as their name.

// Each `html` below is only the words. renderTemplate() puts them inside the
// shared clay layout (lib/email-layout.js), titled with `heading`, or with
// the subject when there is none. An edited template saved as a complete
// page of its own is sent exactly as saved.

import { button, emailLayout, highlight, COLOURS, LINK, MUTED, TEXT } from "./email-layout.js";

export const EMAIL_TEMPLATES = {
  "member-welcome": {
    label: "Collective: welcome (after payment)",
    description:
      "Sent when someone joins the Collective through Stripe. Contains their first sign-in link.",
    vars: ["greeting_name", "link", "expires_in", "dues_note", "site"],
    subject: "Welcome to the Montessori Adolescent Collective",
    photo: "eggs",
    html: `
      <p ${TEXT}>Welcome{{greeting_name}}, you're in.</p>
      <p ${TEXT}>The Montessori Adolescent Collective is a collaborative online community
      for all things third plane of development. Use the link below to sign in
      and set up your profile.</p>
      ${button("{{link}}", "Sign in to the Collective")}
      <p ${MUTED}>This link works once and expires in {{expires_in}}.
      You can always request a fresh one on the <a ${LINK} href="{{site}}/collective/login/">sign-in page</a>.</p>
      {{dues_note}}
      <p ${MUTED}>Please take a moment to read our
      <a ${LINK} href="{{site}}/collective/guidelines/">community guidelines</a> before posting.</p>`,
  },

  "member-login-link": {
    label: "Collective: sign-in link",
    description: "Sent when a member requests a magic sign-in link.",
    vars: ["greeting_name", "link", "expires_in"],
    subject: "Your sign-in link for the Collective",
    html: `
      <p ${TEXT}>Hello{{greeting_name}},</p>
      <p ${TEXT}>Here is your sign-in link for the Montessori Adolescent Collective:</p>
      ${button("{{link}}", "Sign in to the Collective")}
      <p ${MUTED}>This link works once and expires in {{expires_in}}.
      If you didn't ask to sign in, you can safely ignore this email.</p>`,
  },

  "member-comped-welcome": {
    label: "Collective: welcome (comped member)",
    description:
      "Sent when an organiser adds someone by hand from Guru → Collective. Explains what the Collective is, that their membership is a gift with no dues, and carries their first sign-in link.",
    vars: ["greeting_name", "link", "expires_in", "site"],
    subject: "You have a place in the Montessori Adolescent Collective",
    photo: "eggs",
    html: `
      <p ${TEXT}>Hello{{greeting_name}},</p>
      <p ${TEXT}>You have been given a place in the <strong>Montessori Adolescent
      Collective</strong>, a collaborative online community connecting Third
      Plane practitioners worldwide.</p>
      <p ${TEXT}>Inside you will find a board for asking questions and sharing work,
      monthly gatherings, a shared library of documents and photographs, and a
      directory of practitioners open to exchanges and pen pal programmes.</p>
      <p ${TEXT}><strong>Your membership is a gift.</strong> There are no dues to pay,
      nothing to set up, and nothing that will expire. Use the link below to
      sign in and set up your profile.</p>
      ${button("{{link}}", "Sign in to the Collective")}
      <p ${MUTED}>This link works once and expires in {{expires_in}}.
      You can always request a fresh one on the <a ${LINK} href="{{site}}/collective/login/">sign-in page</a>. There are
      no passwords: we email you a link each time, or you can set a password once
      you are inside.</p>
      <p ${MUTED}>Please take a moment to read our
      <a ${LINK} href="{{site}}/collective/guidelines/">community guidelines</a> before
      posting. They are short, and everyone agrees to them on the way in.</p>`,
  },

  "event-rsvp": {
    label: "Collective: RSVP confirmation",
    description:
      "Sent when a member RSVPs to a gathering. Carries the joining link when the event has one, and promises it by email when it does not.",
    vars: ["greeting_name", "event_title", "event_when", "site"],
    subject: "You're coming to {{event_title}}",
    html: `
      <p ${TEXT}>Hello{{greeting_name}},</p>
      <p ${TEXT}>You're on the list for <strong>{{event_title}}</strong>. Here are the details:</p>
      {{when_block}}
      {{join_block}}
      <p ${MUTED}>Changed your mind? You can take your name off the list on the
      <a ${LINK} href="{{site}}/collective/events/">Events page</a>, any time.</p>`,
  },

  "member-new-message": {
    label: "Collective: new direct message",
    description:
      "Sent when a member receives a direct message. A message from an admin (Jarin) always sends one. Between members, only for a new conversation, or when they had already read everything before it, so a back-and-forth doesn't email every line. The button opens that conversation.",
    vars: ["greeting_name", "sender_name", "excerpt", "link", "site"],
    subject: "{{sender_name}} sent you a message",
    html: `
      <p ${TEXT}>Hello{{greeting_name}},</p>
      <p ${TEXT}><strong>{{sender_name}}</strong> sent you a message in the Collective:</p>
      ${highlight("{{excerpt}}")}
      ${button("{{link}}", "Read and reply")}
      <p ${MUTED}>Replies happen in the Collective, not by email. This address
      isn't monitored for conversations between members.</p>`,
  },

  "member-login-suspended": {
    label: "Collective: sign-in refused (membership paused)",
    description:
      "Sent instead of a sign-in link when the membership is suspended.",
    vars: [],
    subject: "About your Collective membership",
    html: `
      <p ${TEXT}>Your membership in the Montessori Adolescent Collective is currently paused,
      so we weren't able to send a sign-in link.</p>
      <p ${TEXT}>If you think this is a mistake, please reply to this email and we'll sort it out.</p>`,
  },

  "member-login-not-member": {
    label: "Collective: sign-in requested by a non-member",
    description:
      "Sent when someone who isn't a member asks for a sign-in link, so a typo doesn't leave them waiting forever.",
    vars: ["site"],
    subject: "Joining the Montessori Adolescent Collective",
    html: `
      <p ${TEXT}>Someone (hopefully you) asked for a sign-in link for the Montessori
      Adolescent Collective using this address, but it isn't a member yet.</p>
      ${button("{{site}}/collective/", "See what the Collective is")}
      <p ${MUTED}>If you joined with a different email address,
      try requesting a link with that one instead.</p>`,
  },

  "admin-login-link": {
    label: "Collective: sign-in link sent by an admin",
    description:
      'Sent when an admin clicks "Send login link" in Guru for a member.',
    vars: ["greeting_name", "link", "expires_in", "site"],
    subject: "Your sign-in link for the Collective",
    html: `
      <p ${TEXT}>Hello{{greeting_name}}, here's a fresh sign-in link:</p>
      ${button("{{link}}", "Sign in to the Collective")}
      <p ${MUTED}>This link works once and expires in {{expires_in}}.
      You can always request another on the <a ${LINK} href="{{site}}/collective/login/">sign-in page</a>.</p>`,
  },

  "recording-access-link": {
    label: "Webinar recording: link to watch",
    description:
      "Sent when someone buys a webinar recording, and again whenever a buyer asks for a fresh link from the webinar's page.",
    vars: ["title", "link", "expires_in", "recording_page"],
    subject: "Your link to watch the webinar recording",
    brand: "site",
    html: `
      <p ${TEXT}>Hello,</p>
      <p ${TEXT}>Thank you for purchasing <strong>{{title}}</strong>. Here is your
      personal link to watch it:</p>
      ${button("{{link}}", "Watch the recording")}
      <p ${MUTED}>The link works for {{expires_in}}, and the device you open
      it on stays signed in. For a fresh link at any time, enter this email
      address on <a ${LINK} href="{{recording_page}}">the webinar's page</a>.</p>
      <p ${MUTED}>This link is yours, so please keep it to yourself. If you
      didn't ask for it, you can safely ignore this email.</p>`,
  },

  "subscriber-welcome": {
    label: "Newsletter: welcome",
    description:
      "Sent when someone subscribes (or re-subscribes) to the newsletter. {{welcome_word}} is \"Welcome\" or \"Welcome back\".",
    vars: ["welcome_word", "first_name", "unsub_url", "site"],
    subject: "Welcome to Montessori for Adolescents",
    heading: "{{welcome_word}}, {{first_name}}!",
    brand: "site",
    photo: "garden",
    footer: `<a href="{{unsub_url}}" ${LINK}>Unsubscribe</a>`,
    html: `
      <p ${TEXT}>Thank you for subscribing to our newsletter. We'll share reflections, resources, and updates about bringing Montessori education to adolescents.</p>
      <p ${TEXT}>In the meantime, visit our <a href="{{site}}/blog/" ${LINK}>blog</a> for the latest posts.</p>
      <p ${TEXT}>Warmly,<br>The Montessori for Adolescents Team</p>`,
  },
};

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[c]);
}

/** How a template is dressed: title, logo, photo and footer. */
export function templateLook(key) {
  const { heading = "", brand = "collective", photo = "", footer = "" } = EMAIL_TEMPLATES[key];
  return { heading, brand, photo, footer };
}

// Templates edited before the clay look carry the old purple in their styles.
const OLD_COLOURS = { "#3f265b": COLOURS.chocolate, "#6b5b7d": COLOURS.muted };
const recolour = (html) => html.replace(/#3f265b|#6b5b7d/gi, (c) => OLD_COLOURS[c.toLowerCase()]);

/** Put a template's words into the layout, unless it is already a full page. */
export function dress(html, subject, look) {
  if (/<html[\s>]/i.test(html)) return html;
  return emailLayout({ ...look, heading: look?.heading || subject, body: recolour(html) });
}

// Fetch the template for `key`: the D1 override if one exists, else the
// coded default. Never throws — email must not break sign-in.
export async function getTemplate(env, key) {
  const def = EMAIL_TEMPLATES[key];
  if (!def) throw new Error(`Unknown email template: ${key}`);
  const look = templateLook(key);
  try {
    const row = await env.SITE_DB.prepare(
      "SELECT subject, html FROM email_templates WHERE key = ?"
    )
      .bind(key)
      .first();
    if (row?.subject && row?.html) {
      return { subject: row.subject, html: row.html, look, overridden: true };
    }
  } catch {
    // Table missing or unreadable: fall through to the default.
  }
  return { subject: def.subject, html: def.html, look, overridden: false };
}

// Replace {{placeholders}}. Values are escaped; a value under `htmlVars`
// (e.g. a pre-built dues paragraph) is inserted as-is.
export function renderTemplate(tpl, vars = {}, htmlVars = {}) {
  const sub = (s) =>
    s.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (_, name) => {
      if (name in htmlVars) return String(htmlVars[name] ?? "");
      if (name in vars) return escapeHtml(String(vars[name] ?? ""));
      return "";
    });
  return { subject: sub(tpl.subject), html: sub(dress(tpl.html, tpl.subject, tpl.look)) };
}

// Convenience: " Jarin" (leading space) or "" — for "Hello{{greeting_name}},"
export function greetingName(name) {
  return name ? ` ${name}` : "";
}
