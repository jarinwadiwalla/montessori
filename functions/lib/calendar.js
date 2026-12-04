// Calendar invites.
//
// A meeting that lives only in an email is a meeting people forget, or never
// see because the email was filed under Promotions. Two things put it on a
// calendar instead: a link that opens Google Calendar with the event filled
// in, and an .ics file that Apple Calendar, Outlook and everything else can
// open.
//
// Two kinds of meeting use this: Collective gatherings, which many members
// are invited to, and the introductory call someone books for themselves.
// They share the writer at the bottom of this file and differ only in the
// words that go on the entry.
//
// Everything is built from stored data, never typed, so the time on the
// calendar cannot drift from the time that was booked or published.

const SITE = "https://montessoriforadolescents.com";
const ORG = "Montessori Adolescent Collective";
const DEFAULT_MINUTES = 60;

// A nudge the day before and an hour before, for calendars that honour
// reminders carried in the file.
const REMINDERS = ["-P1D", "-PT1H"];

// Start and end as Dates. An event with no end, or an end that is not after
// its start, is given an hour: long enough to block out, short enough not to
// swallow someone's evening.
export function eventWindow(event) {
  const start = new Date(event?.starts_at);
  if (Number.isNaN(start.getTime())) return null;
  let end = event.ends_at ? new Date(event.ends_at) : null;
  if (!end || Number.isNaN(end.getTime()) || end <= start) {
    end = new Date(start.getTime() + DEFAULT_MINUTES * 60 * 1000);
  }
  return { start, end };
}

// 20261004T130000Z — UTC, so no timezone database is needed anywhere.
function stamp(date) {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

function isOnline(location) {
  return !location || /^\s*(online|virtual|zoom|google meet|meet)\s*$/i.test(location);
}

// ---- Collective gatherings -------------------------------------------

// The words that go on the calendar entry.
export function calendarText(event) {
  const title = `${String(event.title || "Gathering").trim()} · ${ORG}`;

  const lines = [];
  if (event.description) lines.push(String(event.description).trim());
  if (event.timezone_note) lines.push(String(event.timezone_note).trim());
  lines.push(
    event.link
      ? `Join: ${event.link}`
      : `The joining link will be on the Events page before we meet.`
  );
  lines.push(`Events page: ${SITE}/collective/events/`);

  const location = isOnline(event.location)
    ? event.link || "Online"
    : String(event.location).trim();

  return { title, details: lines.join("\n\n"), location };
}

// A link that opens Google Calendar with the event ready to save.
export function googleCalendarUrl(event) {
  const window = eventWindow(event);
  if (!window) return "";
  const { title, details, location } = calendarText(event);
  return googleUrl({
    title,
    start: window.start,
    end: window.end,
    details,
    location,
  });
}

// The whole calendar file. `now` is injectable so tests are repeatable.
export function buildIcs(event, { now = new Date() } = {}) {
  const window = eventWindow(event);
  if (!window) return "";
  const { title, details, location } = calendarText(event);
  const modified = new Date(event.updated_at || "");

  return writeIcs({
    uid: event.id,
    start: window.start,
    end: window.end,
    summary: title,
    description: details,
    location,
    url: event.link || `${SITE}/collective/events/`,
    status: event.status === "cancelled" ? "CANCELLED" : "CONFIRMED",
    lastModified: Number.isNaN(modified.getTime()) ? null : modified,
    alarms: REMINDERS,
    now,
  });
}

// inaugural-gathering-2026-10-04.ics
export function icsFilename(event) {
  const window = eventWindow(event);
  return dayFilename(event.title || "gathering", window && window.start);
}

// The path a signed-in member downloads the file from.
export function icsPath(event) {
  return `/api/community/event-ics?id=${encodeURIComponent(event.id)}`;
}

// What an email needs to carry the invite: a line for the body with the
// one-click Google link, and the .ics as an attachment for Apple Calendar,
// Outlook and the rest. An event whose date can't be read gets neither, and
// the email goes out as it would have.
export function inviteForEmail(event) {
  const ics = buildIcs(event);
  const google = googleCalendarUrl(event);
  if (!ics || !google) return { calendarBlock: "", attachments: undefined };

  return {
    calendarBlock: calendarBlock(google, { text: "#6b5b7d", link: "#3f265b" }),
    // No content type given: Resend derives text/calendar from ".ics",
    // which is the documented path and one less thing for it to refuse.
    attachments: [{ filename: icsFilename(event), content: toBase64(ics) }],
  };
}

// ---- The introductory call -------------------------------------------

const CALL_MINUTES = 30;

// What goes on the two calendars for one booked call.
//
// `audience` is "host" for Jarin's copy, which carries who booked and how to
// reach them, or "visitor" for theirs, which carries only what they need.
// Both describe the same meeting and share a UID, so a later update to the
// same slot replaces the entry rather than adding a second one.
//
// Nothing here is a wire format: it is the booking, in the words each side
// should read, ready for writeIcs and googleUrl below.
export function callEvent(booking, audience = "visitor") {
  const start = new Date(booking?.slotIso);
  if (Number.isNaN(start.getTime())) return null;

  const minutes = Number(booking.minutes) || CALL_MINUTES;
  const end = new Date(start.getTime() + minutes * 60 * 1000);
  const about = String(booking.about || "Introductory").trim();
  const name = String(booking.name || "").trim();
  const link = String(booking.meetLink || "").trim();
  const forHost = audience === "host";

  const summary = forHost
    ? `${about} call: ${name || "a booking"}`
    : `${about} call with Montessori for Adolescents`;

  const lines = [`A ${minutes}-minute call on Google Meet.`];

  if (forHost) {
    const who = [
      name ? `Booked by: ${name}` : null,
      booking.email ? `Email: ${booking.email}` : null,
      booking.phone ? `Phone: ${booking.phone}` : null,
      booking.visitorTz ? `Their timezone: ${booking.visitorTz}` : null,
      booking.slotVisitor ? `Their local time: ${booking.slotVisitor}` : null,
    ].filter(Boolean);
    if (who.length) lines.push(who.join("\n"));
    if (booking.note) lines.push(`What they wrote:\n${String(booking.note).trim()}`);
  }

  lines.push(
    link
      ? `Join: ${link}`
      : "The Google Meet link will be emailed before the call."
  );
  if (!forHost) lines.push("To move it or cancel, reply to your confirmation email.");

  return {
    // The slot is UNIQUE in the table, so the instant alone identifies the
    // call and needs nothing from the database.
    uid: `call-${stamp(start)}`,
    start,
    end,
    summary,
    description: lines.join("\n\n"),
    location: link || "Google Meet",
    url: link || `${SITE}/`,
    about,
  };
}

// The invite for one side of a booked call: the Google link for the body,
// and the .ics attached. A booking whose time can't be read gets neither,
// and the confirmation email goes out as it would have.
export function inviteForCall(booking, audience = "visitor") {
  const event = callEvent(booking, audience);
  if (!event) return { calendarBlock: "", attachments: undefined };

  const ics = writeIcs({ ...event, product: "Calls", alarms: REMINDERS });
  const google = googleUrl({
    title: event.summary,
    start: event.start,
    end: event.end,
    details: event.description,
    location: event.location,
  });

  return {
    // The booking emails are earth and terracotta, not Collective purple.
    calendarBlock: calendarBlock(google, { text: "#6E5D50", link: "#96552B" }),
    attachments: [
      {
        filename: dayFilename(`${event.about} call`, event.start),
        content: toBase64(ics),
      },
    ],
  };
}

// ---- The writer both kinds of invite share ---------------------------

function escapeText(value) {
  return String(value ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\;")
    .replace(/,/g, "\\,");
}

// RFC 5545: no line longer than 75 octets; continuation lines start with a
// space. Counted in bytes, and never split inside a multi-byte character.
function fold(line) {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;
  const out = [];
  let current = "";
  let bytes = 0;
  let limit = 75;
  for (const ch of line) {
    const size = encoder.encode(ch).length;
    if (bytes + size > limit) {
      out.push(current);
      current = " ";
      bytes = 1;
      limit = 75;
    }
    current += ch;
    bytes += size;
  }
  out.push(current);
  return out.join("\r\n");
}

// A link that opens Google Calendar with the meeting ready to save.
export function googleUrl({ title, start, end, details, location }) {
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    dates: `${stamp(start)}/${stamp(end)}`,
    details,
    location,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

// The .ics file itself. Everything is decided by the caller: this writes it
// and nothing else. METHOD is PUBLISH, never REQUEST, so no calendar sends
// an RSVP to an address nobody reads; both sides arrange the meeting by
// replying to the email they were sent.
export function writeIcs({
  uid,
  start,
  end,
  summary,
  description,
  location,
  url,
  product = "Collective",
  status = "CONFIRMED",
  lastModified = null,
  alarms = [],
  now = new Date(),
}) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//Montessori for Adolescents//${product}//EN`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${escapeText(uid)}@montessoriforadolescents.com`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${escapeText(summary)}`,
    `DESCRIPTION:${escapeText(description)}`,
    `LOCATION:${escapeText(location)}`,
    `URL:${url}`,
    `STATUS:${status}`,
  ];
  if (lastModified) lines.push(`LAST-MODIFIED:${stamp(lastModified)}`);
  for (const trigger of alarms) {
    lines.push(
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeText(summary)}`,
      `TRIGGER:${trigger}`,
      "END:VALARM"
    );
  }
  lines.push("END:VEVENT", "END:VCALENDAR");

  return lines.map(fold).join("\r\n") + "\r\n";
}

// partnership-call-2027-01-15.ics
function dayFilename(label, date) {
  const slug =
    String(label || "meeting")
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "meeting";
  const day = date && !Number.isNaN(date.getTime())
    ? date.toISOString().slice(0, 10)
    : "";
  return day ? `${slug}-${day}.ics` : `${slug}.ics`;
}

// Base64 of the UTF-8 bytes, for an email attachment. btoa() alone would
// throw on any character outside Latin-1.
export function toBase64(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// The line in the email body that offers both ways in.
function calendarBlock(google, colour) {
  return (
    `<p style="color:${colour.text};font-size:14px;margin-top:20px;">Put it in your calendar: ` +
    `<a href="${escapeHtml(google)}" style="color:${colour.link};">add to Google Calendar</a>, ` +
    `or open the attached invite for Apple Calendar and Outlook.</p>`
  );
}
