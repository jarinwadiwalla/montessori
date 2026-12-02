/* ── Collective tab: member admin, invites, reports ── */

async function colLoad() {
  colLoadEvents();
  const data = await apiFetch("/api/community/admin-members");
  if (!data) return;

  const body = document.getElementById("col-members-body");
  const members = data.members || [];
  if (!members.length) {
    body.innerHTML = '<tr><td colspan="7" class="empty-state">No members yet.</td></tr>';
  } else {
    body.innerHTML = members.map((m) => {
      const plan = m.comped
        ? "comped"
        : `${m.plan || "?"}${m.subscription_status && m.subscription_status !== "active" ? ` (${m.subscription_status})` : ""}`;
      const suspended = m.status === "suspended";
      return `<tr${suspended ? ' style="opacity:.55;"' : ""}>
        <td>${escapeHtml(m.name || "—")}${m.role === "admin" ? ' <span class="badge">admin</span>' : ""}</td>
        <td>${escapeHtml(m.email)}</td>
        <td>${escapeHtml(m.location || "—")}</td>
        <td>${escapeHtml(plan)}</td>
        <td>${m.joined_at ? new Date(m.joined_at).toLocaleDateString() : ""}</td>
        <td>${m.last_seen_at ? new Date(m.last_seen_at).toLocaleDateString() : "never"}</td>
        <td style="white-space:nowrap;">
          <button class="btn btn-secondary btn-sm" onclick="colResendWelcome('${m.id}', '${escapeHtml(m.name || m.email)}')">Resend welcome</button>
          <button class="btn btn-secondary btn-sm" onclick="colSendLink('${m.id}')">Send login link</button>
          ${suspended
            ? `<button class="btn btn-secondary btn-sm" onclick="colAction('${m.id}','reactivate')">Reactivate</button>`
            : `<button class="btn btn-danger btn-sm" onclick="colSuspend('${m.id}', '${escapeHtml(m.name || m.email)}')">Suspend</button>`}
        </td>
      </tr>`;
    }).join("");
  }

  const reportsEl = document.getElementById("col-reports");
  const reports = data.reports || [];
  if (!reports.length) {
    reportsEl.innerHTML = '<p class="empty-state">No open reports.</p>';
  } else {
    reportsEl.innerHTML = reports.map((r) => `
      <div class="campaign-item">
        <div>
          <strong>${escapeHtml(r.reporter_name || "Someone")}</strong> reported a ${escapeHtml(r.target_type || "post")}
          <div style="font-size:12px;color:var(--gray-400);">${escapeHtml(r.reason || "")}</div>
          <div style="font-size:12px;color:var(--gray-500);">${r.created_at ? new Date(r.created_at).toLocaleString() : ""}</div>
        </div>
        <button class="btn btn-secondary btn-sm" onclick="colResolveReport('${r.id}')">Resolve</button>
      </div>
    `).join("");
  }
}

// ---- events -------------------------------------------------

let colEventsById = {};

async function colLoadEvents() {
  const data = await apiFetch("/api/community/events?when=upcoming");
  if (!data) return;
  const wrap = document.getElementById("col-events");
  const events = data.events || [];
  if (!events.length) {
    wrap.innerHTML = '<p class="empty-state">No upcoming events.</p>';
    return;
  }
  colEventsById = Object.fromEntries(events.map((e) => [e.id, e]));
  wrap.innerHTML = events.map((e) => `
    <div class="campaign-item"${e.status === "cancelled" ? ' style="opacity:.55;"' : ""}>
      <div>
        <strong>${escapeHtml(e.title)}</strong>
        ${e.status === "cancelled" ? '<span class="badge">cancelled</span>' : ""}
        <div style="font-size:12px;color:var(--gray-500);">
          ${new Date(e.starts_at).toLocaleString()} · ${escapeHtml(e.kind)} · ${e.rsvp_count} going${e.capacity ? ` / ${e.capacity}` : ""}
        </div>
      </div>
      <div style="display:flex;gap:6px;align-items:center;">
        ${e.calendar ? `<button class="btn btn-secondary btn-sm" data-calendar="${escapeHtml(e.calendar.google)}" onclick="colCopyCalendarLink(this)" title="A link that opens Google Calendar with this event filled in. Paste it behind a button in a campaign email.">Copy calendar link</button>` : ""}
        ${e.status === "cancelled" ? "" : `<button class="btn btn-primary btn-sm" onclick="colDraftInvite('${e.id}')" title="Opens the Newsletter tab with an invite email for this meeting, with personal Yes and No buttons for each member.">Draft invite email</button>`}
        <button class="btn btn-secondary btn-sm" onclick="colShowRsvps('${e.id}')">RSVPs</button>
        ${e.status === "cancelled" ? "" : `<button class="btn btn-danger btn-sm" onclick="colCancelEvent('${e.id}', '${escapeHtml(e.title)}')">Cancel event</button>`}
      </div>
    </div>
    <div id="rsvps-${e.id}" style="display:none;"></div>
  `).join("");
}

// The "add to Google Calendar" link for an event, for pasting into a
// campaign email. It carries the joining link, so it belongs only in
// emails to members.
async function colCopyCalendarLink(button) {
  const link = button.dataset.calendar || "";
  try {
    await navigator.clipboard.writeText(link);
    showToast("Calendar link copied. Paste it behind a button in your email.", "success");
  } catch {
    window.prompt("Copy this calendar link:", link);
  }
}

// Who has RSVP'd, with their emails, so a joining link can be sent out.
// Members' emails are shown nowhere else; this is admin-only by design.
async function colShowRsvps(eventId) {
  const box = document.getElementById(`rsvps-${eventId}`);
  if (!box) return;

  if (box.style.display === "block") {
    box.style.display = "none";
    return;
  }

  box.style.display = "block";
  box.innerHTML = '<p class="empty-state">Loading…</p>';

  const data = await apiFetch(
    `/api/community/admin-event-rsvps?event_id=${encodeURIComponent(eventId)}`
  );
  if (!data) return;

  if (!data.count && !data.declined_count) {
    box.innerHTML = '<p class="empty-state">Nobody has answered yet.</p>';
    return;
  }

  const rows = data.going
    .map(
      (g) => `<tr>
        <td>${escapeHtml(g.name)}</td>
        <td>${escapeHtml(g.email)}</td>
        <td style="color:var(--gray-500);">${new Date(g.rsvped_at).toLocaleDateString()}</td>
      </tr>`
    )
    .join("");

  const declinedRows = (data.declined || [])
    .map(
      (g) => `<tr>
        <td>${escapeHtml(g.name)}</td>
        <td>${escapeHtml(g.email)}</td>
        <td style="color:var(--gray-500);">${new Date(g.answered_at).toLocaleDateString()}</td>
      </tr>`
    )
    .join("");

  const declinedBlock = data.declined_count
    ? `<div style="margin-top:16px;">
        <strong>${data.declined_count} can't make it</strong>
        <div class="table-wrapper" style="margin-top:8px;">
          <table>
            <thead><tr><th>Name</th><th>Email</th><th>Answered</th></tr></thead>
            <tbody>${declinedRows}</tbody>
          </table>
        </div>
      </div>`
    : "";

  box.innerHTML = `
    <div class="card" style="margin:8px 0 16px;">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:8px;">
        <strong>${data.count} coming</strong>
        <button class="btn btn-secondary btn-sm" onclick="colCopyRsvpEmails('${eventId}')">Copy all emails</button>
      </div>
      ${data.count ? `<div class="table-wrapper">
        <table>
          <thead><tr><th>Name</th><th>Email</th><th>RSVP'd</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>` : '<p class="empty-state">Nobody has said yes yet.</p>'}
      <textarea id="rsvp-emails-${eventId}" readonly rows="2"
        class="form-input" style="margin-top:8px;font-size:12px;"
      >${escapeHtml(data.emails)}</textarea>
      <p style="font-size:12px;color:var(--gray-500);margin-top:6px;">
        Paste these into the <strong>Bcc</strong> field so members can't see each other's addresses.
      </p>
      ${declinedBlock}
    </div>
  `;
}

function colCopyRsvpEmails(eventId) {
  const field = document.getElementById(`rsvp-emails-${eventId}`);
  if (!field) return;
  field.select();
  navigator.clipboard
    .writeText(field.value)
    .then(() => showToast("Emails copied", "success"))
    .catch(() => showToast("Select the box and copy manually", "error"));
}

async function colAddEvent() {
  const starts = document.getElementById("ev-starts").value;
  const ends = document.getElementById("ev-ends").value;
  const data = await apiFetch("/api/community/events", {
    method: "POST",
    body: JSON.stringify({
      kind: document.getElementById("ev-kind").value,
      title: document.getElementById("ev-title").value,
      starts_at: starts ? new Date(starts).toISOString() : "",
      ends_at: ends ? new Date(ends).toISOString() : "",
      timezone_note: document.getElementById("ev-tz").value,
      location: document.getElementById("ev-location").value,
      link: document.getElementById("ev-link").value,
      capacity: Number(document.getElementById("ev-capacity").value) || 0,
      description: document.getElementById("ev-description").value,
    }),
  });
  if (data) {
    showToast("Event added.", "success");
    ["ev-title", "ev-starts", "ev-ends", "ev-tz", "ev-location", "ev-link", "ev-description"].forEach(
      (id) => (document.getElementById(id).value = "")
    );
    document.getElementById("ev-capacity").value = "0";
    colLoadEvents();
  }
}

function colCancelEvent(id, title) {
  openModal(
    "Cancel event",
    `Cancel "${title}"? Members who RSVP'd will see it marked as cancelled.`,
    async () => {
      const data = await apiFetch("/api/community/events", {
        method: "DELETE",
        body: JSON.stringify({ id }),
      });
      if (data) { showToast("Event cancelled.", "success"); colLoadEvents(); }
    }
  );
}

async function colInvite() {
  const email = document.getElementById("col-invite-email").value.trim();
  const name = document.getElementById("col-invite-name").value.trim();
  if (!email) { showToast("An email is required.", "error"); return; }

  const data = await apiFetch("/api/community/admin-members", {
    method: "POST",
    body: JSON.stringify({ email, name }),
  });
  if (!data) return;

  showToast(
    data.created
      ? data.emailed
        ? "Member added and welcome email sent."
        : "Member added, but the welcome email did not send. Use Send login link."
      : "Already a member, reactivated.",
    data.created && !data.emailed ? "error" : "success"
  );
  document.getElementById("col-invite-email").value = "";
  document.getElementById("col-invite-name").value = "";
  colLoad();
}

async function colAction(id, action) {
  const data = await apiFetch("/api/community/admin-members", {
    method: "PUT",
    body: JSON.stringify({ id, action }),
  });
  if (data) colLoad();
}

function colSuspend(id, label) {
  openModal(
    "Suspend member",
    `Suspend ${label}? They are signed out everywhere immediately and lose access until reactivated. Their posts stay.`,
    () => colAction(id, "suspend")
  );
}

async function colSendLink(id) {
  const data = await apiFetch("/api/community/admin-members", {
    method: "PUT",
    body: JSON.stringify({ id, action: "send_login_link" }),
  });
  if (data) showToast("Sign-in link sent.", "success");
}

// The full welcome, not just a link. For anyone added before the welcome
// was wired into the invite step, or who lost the original.
async function colResendWelcome(id, who) {
  if (!confirm(`Send the welcome email to ${who} again?\n\nIt explains what the Collective is, that their membership is free, and carries a fresh sign-in link valid for 24 hours.`)) return;
  const data = await apiFetch("/api/community/admin-members", {
    method: "PUT",
    body: JSON.stringify({ id, action: "resend_welcome" }),
  });
  if (data) showToast("Welcome email sent.", "success");
}

async function colResolveReport(reportId) {
  const data = await apiFetch("/api/community/admin-members", {
    method: "DELETE",
    body: JSON.stringify({ report_id: reportId }),
  });
  if (data) { showToast("Report resolved.", "success"); colLoad(); }
}

// ---- meeting invite email -------------------------------------
//
// Opens the Newsletter tab with an invite for this meeting, addressed to
// Collective Members Only. The Yes / No buttons use {{rsvpYesUrl:<id>}} and
// {{rsvpNoUrl:<id>}}: when the email is sent, each member's copy gets their
// own links, and their answer is recorded under RSVPs and emailed to you.
// Edit the words freely; keep the two button links as they are.

function colInviteWhen(e) {
  const d = new Date(e.starts_at);
  const date = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(d);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
  return { long: `${date}, ${time} UTC`, short: new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "long" }).format(d) };
}

function colInviteHtml(e) {
  const site = "https://montessoriforadolescents.com";
  const when = colInviteWhen(e);
  const p = (text, style = "") => `<p style="margin:0 0 16px;${style}">${text}</p>`;
  const btn = (href, label, solid) =>
    `<a href="${href}" style="display:inline-block;padding:14px 26px;border-radius:999px;text-decoration:none;font-size:16px;border:2px solid #3E312A;${solid ? "background:#3E312A;color:#ffffff;" : "background:#ffffff;color:#3E312A;"}">${label}</a>`;
  const description = (e.description || "").trim()
    ? (e.description || "").trim().split(/\n{2,}/).map((para) => p(escapeHtml(para).replace(/\n/g, "<br>"))).join("")
    : "";

  return `<!DOCTYPE html>
<html><body style="margin:0;padding:0;background:#F5EFE8;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#F5EFE8;"><tr><td align="center" style="padding:32px 16px;">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:12px;"><tr><td style="padding:36px 32px;font-family:Georgia,'Times New Roman',serif;font-size:17px;line-height:1.6;color:#3E312A;">
<p style="margin:0 0 28px;text-align:center;"><img src="${site}/images/collective/logo-chocolate.png" width="300" height="52" alt="The Montessori Adolescent Collective" style="display:inline-block;width:300px;max-width:100%;height:auto;border:0;"></p>
${p("Dear friends,")}
${p("Our next Collective meeting is coming up, and we would love to see you there.")}
<table width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 24px;"><tr><td style="background:#EEE4DB;border-left:4px solid #D0905B;border-radius:0 8px 8px 0;padding:18px 22px;">
<p style="margin:0;font-size:19px;"><strong>${escapeHtml(e.title)}</strong></p>
<p style="margin:6px 0 0;">${escapeHtml(when.long)}</p>
${e.timezone_note ? `<p style="margin:6px 0 0;font-size:15px;color:#5c4a3a;">${escapeHtml(e.timezone_note)}</p>` : ""}
</td></tr></table>
${description}
${p("<strong>Will you join us?</strong> Just tap one button so we know whether to expect you.")}
<table cellpadding="0" cellspacing="0" style="margin:0 0 24px;"><tr>
<td style="padding:0 10px 10px 0;">${btn(`{{rsvpYesUrl:${e.id}}}`, "Yes, I'll be there", true)}</td>
<td style="padding:0 0 10px 0;">${btn(`{{rsvpNoUrl:${e.id}}}`, "No, I can't make it", false)}</td>
</tr></table>
${p("If you say yes, we will send you a confirmation with the meeting details and a calendar invite.", "font-size:15px;color:#5c4a3a;")}
${p(`Can't make it this time? We would still love to hear from you. Please leave a little update in the <a href="${site}/collective/portal/" style="color:#b87440;">Feed</a> so everyone knows what you are working on.`)}
<table width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 24px;"><tr><td style="background:#F5EFE8;border-radius:8px;padding:18px 22px;">
<p style="margin:0 0 8px;"><strong>A reminder about our resource library</strong></p>
<p style="margin:0 0 14px;">We now have an amazing library of over 50 documents, shared by members for one another. If you have something helpful, please add it to the library so we can all benefit.</p>
<p style="margin:0;">${btn(`${site}/collective/resources/`, "Visit the resource library", false)}</p>
</td></tr></table>
${p("Warmly,<br>Jarin")}
</td></tr></table>
</td></tr></table>
</body></html>`;
}

function colDraftInvite(eventId) {
  const e = colEventsById[eventId];
  if (!e) return;

  const fill = () => {
    switchTab("newsletter");
    // After switchTab, which restores any auto-saved draft.
    // One saved draft per meeting: drafting again updates it, not a copy.
    nlSetCurrentDraft(`nldraft-invite-${e.id}`, `Invite: ${e.title}, ${colInviteWhen(e).short}`);
    document.getElementById("nl-subject").value = `Will you join us? ${e.title}, ${colInviteWhen(e).short}`;
    document.getElementById("nl-visual-editor").innerHTML = "";
    nlSetMode("html");
    document.getElementById("nl-html-editor").value = colInviteHtml(e);
    const audience = document.getElementById("nl-audience");
    audience.value = "collective";
    nlUpdateAudienceInfo();
    nlSaveNow().then(() => nlLoadNewsletterDrafts());
    showToast("Invite drafted for Collective Members Only and saved to your drafts. Send yourself a test first.", "success");
  };

  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(NL_AUTOSAVE_KEY) || "null"); } catch {}
  if (saved && (saved.subject || saved.body)) {
    openModal(
      "Replace the draft in Newsletter?",
      "There is already an email open in the Newsletter tab. If it is a saved draft it stays in your Drafts list; otherwise save it first. Drafting this invite replaces what is on screen (and this meeting's saved invite, if you drafted one before).",
      fill
    );
  } else {
    fill();
  }
}
