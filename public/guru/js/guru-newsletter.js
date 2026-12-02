/* ── Guru Newsletter ── */

var _nlMode = "visual";
var _nlAutoSaveTimer = null;
const NL_AUTOSAVE_KEY = "montessori-nl-autosave";

// The named draft being edited, if any. While one is open, every change is
// saved into that same draft on the server: one draft per email, never a
// pile of copies. Empty until the first "Save Draft" names it.
var _nlDraftId = "";
var _nlDraftName = "";

function nlSetCurrentDraft(id, name) {
  _nlDraftId = id || "";
  _nlDraftName = name || "";
}

function nlStatus(text) {
  const el = document.getElementById("nl-autosave-status");
  if (el) el.textContent = text;
}

// ── Auto-save ──
// Always to this browser; also to the open named draft on the server.
function nlAutoSave() {
  clearTimeout(_nlAutoSaveTimer);
  _nlAutoSaveTimer = setTimeout(nlSaveNow, 2000);
}

async function nlSaveNow() {
  clearTimeout(_nlAutoSaveTimer);
  const subject = document.getElementById("nl-subject").value;
  const body = nlGetHtml();
  if (!subject && !body) return false;
  try {
    // The audience is saved too: a meeting invite restored after a reload
    // must not quietly fall back to "All Subscribers".
    const audience = document.getElementById("nl-audience").value;
    localStorage.setItem(NL_AUTOSAVE_KEY, JSON.stringify({
      subject, body, audience, draftId: _nlDraftId, draftName: _nlDraftName, savedAt: new Date().toISOString(),
    }));
  } catch {}

  if (!_nlDraftId) {
    nlStatus(`Auto-saved in this browser at ${new Date().toLocaleTimeString()}. Click Save Draft to keep it in your drafts.`);
    return true;
  }
  const data = await apiFetch("/api/newsletter-templates", {
    method: "POST",
    body: JSON.stringify({ id: _nlDraftId, name: `[Draft] ${_nlDraftName}`, subject, body }),
  });
  if (data) {
    nlStatus(`Saved to draft "${_nlDraftName}" at ${new Date().toLocaleTimeString()}`);
    return true;
  }
  nlStatus("Could not save to your drafts just now. Your work is still auto-saved in this browser.");
  return false;
}

// The contenteditable visual editor drops <!DOCTYPE>, <html>, <head> and <body>,
// so anything that looks like a full email document is edited as HTML instead.
function nlIsFullDocument(html) {
  return /<(!doctype|html|body)\b/i.test(html || "");
}

function nlRestoreAutosave() {
  try {
    const raw = localStorage.getItem(NL_AUTOSAVE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (!saved.subject && !saved.body) return;
    document.getElementById("nl-subject").value = saved.subject || "";
    if (saved.audience) document.getElementById("nl-audience").value = saved.audience;
    nlSetCurrentDraft(saved.draftId, saved.draftName);
    if (nlIsFullDocument(saved.body)) {
      // A full email document loses its wrapper if it goes through the visual
      // editor, so restore it as HTML and leave the visual editor empty.
      document.getElementById("nl-visual-editor").innerHTML = "";
      nlSetMode("html");
      document.getElementById("nl-html-editor").value = saved.body || "";
    } else {
      document.getElementById("nl-html-editor").value = saved.body || "";
      document.getElementById("nl-visual-editor").innerHTML = saved.body || "";
    }
    nlStatus(_nlDraftId
      ? `Editing draft "${_nlDraftName}". Changes save automatically.`
      : `Restored auto-save from ${new Date(saved.savedAt).toLocaleString()}`);
  } catch {}
}

function nlClearCompose() {
  if (!confirm("Clear the compose area?")) return;
  document.getElementById("nl-subject").value = "";
  document.getElementById("nl-visual-editor").innerHTML = "";
  document.getElementById("nl-html-editor").value = "";
  try { localStorage.removeItem(NL_AUTOSAVE_KEY); } catch {}
  // Clearing starts a new email. The draft that was open stays in Drafts.
  nlSetCurrentDraft("", "");
  nlStatus("");
}

// ── Named drafts (D1) ──
// The first Save Draft asks for a name; after that the same draft is
// updated in place (and auto-saved as you type), never copied.
async function nlSaveDraft() {
  const subject = document.getElementById("nl-subject").value.trim();
  const body = nlGetHtml();
  if (!subject && !body) { showToast("Nothing to save", "error"); return; }

  if (!_nlDraftId) {
    const name = prompt("Name this draft:", subject || "Untitled draft");
    if (!name) return;
    nlSetCurrentDraft("nldraft-" + Date.now(), name.trim());
  }
  if (await nlSaveNow()) {
    showToast(`Draft "${_nlDraftName}" saved`, "success");
    nlLoadTemplates();
    nlLoadNewsletterDrafts();
  }
}

async function nlLoadNewsletterDrafts() {
  const data = await apiFetch("/api/newsletter-templates");
  if (!data) return;
  const drafts = (data.templates || []).filter((t) => t.name.startsWith("[Draft]"));
  const card = document.getElementById("nl-drafts-card");
  const container = document.getElementById("nl-drafts-list");
  if (drafts.length === 0) {
    card.style.display = "none";
    return;
  }
  card.style.display = "";
  container.innerHTML = drafts.map((d) => `
    <div class="draft-item">
      <div>
        <span class="draft-title" onclick="nlUseTemplate('${escapeHtml(d.id)}')">${escapeHtml(d.name.replace("[Draft] ", ""))}</span>
        <span class="draft-date">${d.subject || ""}</span>
      </div>
      <div class="btn-group">
        <button class="btn btn-sm btn-secondary" onclick="nlUseTemplate('${escapeHtml(d.id)}')">Load</button>
        <button class="btn btn-sm btn-danger" onclick="nlRemoveTemplate('${escapeHtml(d.id)}')">Delete</button>
      </div>
    </div>
  `).join("");
}

// ── Mode toggle ──
function nlSetMode(mode) {
  _nlMode = mode;
  document.querySelectorAll(".mode-btn").forEach((b) => b.classList.remove("active"));
  document.querySelector(`.mode-btn[onclick="nlSetMode('${mode}')"]`).classList.add("active");

  if (mode === "visual") {
    // Sync HTML to visual
    const html = document.getElementById("nl-html-editor").value;
    if (html) document.getElementById("nl-visual-editor").innerHTML = html;
    document.getElementById("nl-visual-wrap").style.display = "";
    document.getElementById("nl-html-wrap").style.display = "none";
  } else {
    // Sync visual to HTML
    const html = document.getElementById("nl-visual-editor").innerHTML;
    document.getElementById("nl-html-editor").value = html;
    document.getElementById("nl-visual-wrap").style.display = "none";
    document.getElementById("nl-html-wrap").style.display = "";
  }
}

function nlGetHtml() {
  if (_nlMode === "visual") {
    return document.getElementById("nl-visual-editor").innerHTML;
  }
  return document.getElementById("nl-html-editor").value;
}

// ── Formatting ──
function nlFormat(command, value) {
  if (command === "createLink") {
    value = prompt("Enter URL:");
    if (!value) return;
  }
  document.execCommand(command, false, value || null);
  document.getElementById("nl-visual-editor").focus();
}

// ── Image upload ──
function nlInsertImage() {
  document.getElementById("nl-image-file").click();
}

async function nlHandleImageUpload(input) {
  const file = input.files[0];
  if (!file) return;
  const url = await uploadImage(file);
  if (url) {
    const imgHtml = `<img src="${url}" alt="${file.name}" width="484" style="display:block;margin:0 auto;max-width:100%;height:auto;">`;
    if (_nlMode === "visual") {
      document.execCommand("insertHTML", false, imgHtml);
    } else {
      const ta = document.getElementById("nl-html-editor");
      ta.setRangeText(imgHtml, ta.selectionStart, ta.selectionEnd, "end");
    }
  }
  input.value = "";
}

// ── Test email presets ──
function nlSetTestEmail(email) {
  document.getElementById("nl-test-email").value = email;
}

async function nlSendTestBoth() {
  const subject = document.getElementById("nl-subject").value.trim();
  const htmlBody = nlGetHtml();
  if (!subject || !htmlBody) { showToast("Subject and body required", "error"); return; }

  const data = await apiFetch("/api/newsletter-send", {
    method: "POST",
    body: JSON.stringify({
      subject,
      htmlBody,
      testEmails: ["jarin.wadiwalla@gmail.com", "bijanrahnamai@gmail.com"],
    }),
  });
  if (data) showToast(`Test sent to Jarin & Bijan`, "success");
}

// ── Send ──
async function nlSendTest() {
  const email = document.getElementById("nl-test-email").value.trim();
  if (!email) { showToast("Enter a test email address", "error"); return; }

  const subject = document.getElementById("nl-subject").value.trim();
  const htmlBody = nlGetHtml();
  if (!subject || !htmlBody) { showToast("Subject and body required", "error"); return; }

  const data = await apiFetch("/api/newsletter-send", {
    method: "POST",
    body: JSON.stringify({ subject, htmlBody, testEmails: [email] }),
  });
  if (data) showToast(`Test sent to ${email}`, "success");
}

// Describes exactly who a send will reach. Every audience names itself; only
// the general one uses the "all" count. An unrecognised tier falls back to
// naming itself too — never to the general number, which is how a webinar
// send once offered to go to all 15 subscribers.
const NL_TIER_LABELS = {
  founding: "founding members",
  donor: "donors",
  collective: "Collective members",
  waitlist: "the Collective waitlist",
  webinar: "webinar buyers",
  downloads: "people who signed up to download a resource",
  subscriber: "subscribers",
};

function nlAudienceLabel(tier, countData, generalCount) {
  if (!tier || tier === "all") {
    return `${generalCount} subscribers (donors not included)`;
  }
  const name = NL_TIER_LABELS[tier] || `the ${tier} group`;
  // The Collective audience comes from the membership table, not the tier
  // column, so it is named without a count rather than given a wrong one.
  if (tier === "collective") return name;
  const n = countData && countData.byTier ? countData.byTier[tier] : undefined;
  return n === undefined ? name : `${n} ${name}`;
}

async function nlSendToAudience() {
  const subject = document.getElementById("nl-subject").value.trim();
  const htmlBody = nlGetHtml();
  if (!subject || !htmlBody) { showToast("Subject and body required", "error"); return; }

  const tier = document.getElementById("nl-audience").value;
  const isAnnouncement = document.getElementById("nl-is-announcement").checked;

  const countData = await apiFetch("/api/subscriber-count");
  // "All Subscribers" excludes donors, so quote the general count, not the total.
  const count = countData ? countData.generalCount : "all";
  const tierLabel = nlAudienceLabel(tier, countData, count);

  // Meeting RSVP buttons only work for Collective members; anyone else gets
  // the Meetings page, which they can't open. Say so before sending.
  const rsvpWarning = /\{\{\s*rsvp(Yes|No)Url:/.test(htmlBody) && tier !== "collective"
    ? " WARNING: this email has meeting RSVP buttons, but the audience is not Collective Members Only."
    : "";

  openModal("Send Newsletter", `Send "${subject}" to ${tierLabel}?${isAnnouncement ? " (announcement mode)" : ""}${rsvpWarning} This cannot be undone.`, async () => {
    const data = await apiFetch("/api/newsletter-send", {
      method: "POST",
      body: JSON.stringify({ subject, htmlBody, tier, isAnnouncement }),
    });
    if (data) {
      showToast(data.message || "Sent!", "success");
      nlLoadCampaigns();
      if (data.failedCount > 0) nlLoadRetries();
    }
  });
}

function nlUpdateAudienceInfo() {
  // Could update count display based on audience
  nlLoadSubscriberCount();
  nlAutoSave();
}

// ── Subscriber count ──
async function nlLoadSubscriberCount() {
  const data = await apiFetch("/api/subscriber-count");
  if (!data) return;
  const audience = document.getElementById("nl-audience").value;
  const el = document.getElementById("nl-subscriber-count");
  el.textContent = nlAudienceLabel(audience, data, data.generalCount);
}

// ── Templates ──
async function nlLoadTemplates() {
  const data = await apiFetch("/api/newsletter-templates");
  if (!data) return;
  const select = document.getElementById("nl-template-select");
  const current = select.value;
  select.innerHTML = '<option value="">-- Select template --</option>';
  (data.templates || []).forEach((t) => {
    const opt = document.createElement("option");
    opt.value = t.id;
    opt.textContent = t.name;
    select.appendChild(opt);
  });
  if (current) select.value = current;
}

async function nlLoadTemplate() {
  const id = document.getElementById("nl-template-select").value;
  if (!id) return;
  const data = await apiFetch("/api/newsletter-templates");
  if (!data) return;
  const tpl = (data.templates || []).find((t) => t.id === id);
  if (tpl) {
    document.getElementById("nl-subject").value = tpl.subject || "";
    // Always load into HTML mode to preserve inline styles and document structure.
    // Switch modes first — nlSetMode("html") copies the visual editor over the
    // textarea, so filling the textarea before the switch would wipe it.
    document.getElementById("nl-visual-editor").innerHTML = "";
    nlSetMode("html");
    document.getElementById("nl-html-editor").value = tpl.body || "";
    // Opening a draft means editing that draft. Opening a template starts a
    // new email from it, so the template itself is never changed by typing.
    if (tpl.id.startsWith("nldraft-")) {
      nlSetCurrentDraft(tpl.id, tpl.name.replace(/^\[Draft\]\s*/, ""));
      nlStatus(`Editing draft "${_nlDraftName}". Changes save automatically.`);
      showToast(`Opened draft: ${_nlDraftName}`, "info");
    } else {
      nlSetCurrentDraft("", "");
      nlStatus("");
      showToast(`Loaded template: ${tpl.name}`, "info");
    }
    // Remember which draft is open, in case the page is reloaded.
    try {
      const audience = document.getElementById("nl-audience").value;
      localStorage.setItem(NL_AUTOSAVE_KEY, JSON.stringify({
        subject: tpl.subject || "", body: tpl.body || "", audience,
        draftId: _nlDraftId, draftName: _nlDraftName, savedAt: new Date().toISOString(),
      }));
    } catch {}
  }
}

async function nlSaveTemplate() {
  const name = prompt("Template name:");
  if (!name) return;
  const subject = document.getElementById("nl-subject").value;
  const body = nlGetHtml();

  const data = await apiFetch("/api/newsletter-templates", {
    method: "POST",
    body: JSON.stringify({ name, subject, body }),
  });
  if (data) {
    showToast("Template saved!", "success");
    nlLoadTemplates();
  }
}

async function nlDeleteTemplate() {
  const id = document.getElementById("nl-template-select").value;
  if (!id) { showToast("Select a template first", "error"); return; }

  openModal("Delete Template", "Delete this template?", async () => {
    const data = await apiFetch("/api/newsletter-templates", {
      method: "DELETE",
      body: JSON.stringify({ id }),
    });
    if (data) {
      showToast("Template deleted", "success");
      document.getElementById("nl-template-select").value = "";
      nlLoadTemplates();
    }
  });
}

async function nlLoadTemplatesList() {
  const data = await apiFetch("/api/newsletter-templates");
  const container = document.getElementById("templates-list");
  if (!data || !data.templates || data.templates.length === 0) {
    container.innerHTML = '<p class="empty-state">No templates saved yet.</p>';
    return;
  }
  container.innerHTML = data.templates.map((t) => `
    <div class="draft-item">
      <div>
        <strong>${escapeHtml(t.name)}</strong>
        <span class="draft-date">${t.subject || ""}</span>
      </div>
      <div class="btn-group">
        <button class="btn btn-sm btn-secondary" onclick="nlUseTemplate('${escapeHtml(t.id)}')">Use</button>
        <button class="btn btn-sm btn-danger" onclick="nlRemoveTemplate('${escapeHtml(t.id)}')">Delete</button>
      </div>
    </div>
  `).join("");
}

async function nlUseTemplate(id) {
  document.getElementById("nl-template-select").value = id;
  await nlLoadTemplate();
  // Switch to compose
  const parent = document.getElementById("section-newsletter");
  parent.querySelectorAll(".sub-tab").forEach((t) => t.classList.remove("active"));
  parent.querySelectorAll(".sub-section").forEach((s) => s.classList.remove("active"));
  parent.querySelector('.sub-tab[data-sub="nl-compose"]').classList.add("active");
  document.getElementById("sub-nl-compose").classList.add("active");
}

async function nlRemoveTemplate(id) {
  openModal("Delete Template", "Delete this template?", async () => {
    await apiFetch("/api/newsletter-templates", { method: "DELETE", body: JSON.stringify({ id }) });
    showToast("Deleted", "success");
    nlLoadTemplatesList();
    nlLoadTemplates();
  });
}

// ── Delivery tracking ──
// Whether Resend is actually telling us what happens to sent emails. For a
// long time it was not, and nothing here said so; this says so.
const NL_TRACKING_LABEL = {
  live: ["Working", "status-approved"],
  waiting: ["Connected, no events yet", "status-pending"],
  unknown: ["Not confirmed", "status-pending"],
  "not-registered": ["Not connected", "status-failed"],
  rejecting: ["Events refused", "status-failed"],
  disabled: ["Switched off in Resend", "status-failed"],
  "no-secret": ["Not connected", "status-failed"],
};

function nlRenderWebhookStatus(st) {
  const box = document.getElementById("webhook-status");
  if (!box) return;
  if (!st) {
    box.innerHTML = '<p style="font-size:13px;color:var(--gray-500);">Could not check delivery tracking.</p>';
    return;
  }

  const [label, cls] = NL_TRACKING_LABEL[st.verdict] || [st.verdict, "status-pending"];
  const h = st.health || {};
  const facts = [];
  if (h.lastReceivedAt) {
    facts.push(`Last event from Resend: ${escapeHtml(h.lastEventType || "event")}, ${new Date(h.lastReceivedAt).toLocaleString()} (${h.receivedCount} in total).`);
  } else {
    facts.push("No event has ever arrived from Resend.");
  }
  if (h.lastRejectedAt) {
    facts.push(`Last refused: ${new Date(h.lastRejectedAt).toLocaleString()}.`);
  }
  if (st.resend && !st.resend.reachable && st.resend.error) {
    facts.push(`Could not ask Resend: ${escapeHtml(st.resend.error)}`);
  }
  const strays = ((st.resend && st.resend.webhooks) || []).filter((w) => !w.isOurs);
  if (strays.length) {
    facts.push(`Resend also has ${strays.length} other webhook${strays.length === 1 ? "" : "s"}: ${strays.map((w) => escapeHtml(w.endpoint)).join(", ")}.`);
  }

  box.innerHTML = `
    <p style="margin:0 0 8px;"><span class="status ${cls}">${escapeHtml(label)}</span></p>
    <p style="font-size:13px;margin:0 0 6px;">${escapeHtml(st.advice || "")}</p>
    <p style="font-size:12px;color:var(--gray-500);margin:0 0 10px;">${facts.join(" ")}</p>
    <div style="display:flex;gap:6px;">
      ${st.verdict === "live" ? "" : '<button class="btn btn-sm btn-outline" onclick="nlReconnectWebhook(this)">Reconnect</button>'}
      <button class="btn btn-sm btn-secondary" onclick="nlLoadWebhookStatus()">Check again</button>
    </div>
  `;
}

async function nlLoadWebhookStatus() {
  nlRenderWebhookStatus(await apiFetch("/api/resend-webhook-status"));
}

async function nlReconnectWebhook(button) {
  button.disabled = true;
  button.textContent = "Reconnecting…";
  const data = await apiFetch("/api/resend-webhook-status", {
    method: "POST",
    body: JSON.stringify({ action: "reconnect" }),
  });
  if (data && data.ok) {
    showToast(
      data.result.action === "created"
        ? "Connected: a new webhook was registered with Resend."
        : "Connected: the existing webhook's signing secret was adopted.",
      "success"
    );
    nlRenderWebhookStatus(data.status);
  } else {
    nlLoadWebhookStatus();
  }
}

// ── Campaigns ──
async function nlLoadCampaigns() {
  nlLoadWebhookStatus();
  const data = await apiFetch("/api/newsletter-campaigns");
  const container = document.getElementById("campaigns-list");
  if (!data || !data.campaigns || data.campaigns.length === 0) {
    container.innerHTML = '<p class="empty-state">No campaigns sent yet.</p>';
    return;
  }
  container.innerHTML = `
    <div class="table-wrapper">
      <table>
        <thead><tr><th>Subject</th><th>Tier</th><th>Sent</th><th>Recipients</th><th>Status</th><th>Date</th><th></th></tr></thead>
        <tbody>
          ${data.campaigns.map((c) => `
            <tr>
              <td>${escapeHtml(c.subject)}</td>
              <td><span class="tier-badge tier-${c.tier || "all"}">${c.tier || "all"}</span></td>
              <td>${c.totalSent}</td>
              <td>${c.totalRecipients}</td>
              <td><span class="status status-${c.status}">${c.status}</span></td>
              <td>${new Date(c.sentAt).toLocaleString()}</td>
              <td>
                <button class="btn btn-sm btn-outline" onclick="nlViewCampaignStats('${escapeHtml(c.id)}')">Stats</button>
              </td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

// Who got it, one line each. "Delivered" means the recipient's mail
// provider accepted it — not that it reached the inbox rather than Spam or
// Promotions, which no sender is told.
const NL_EVENT_LABEL = {
  queued: "Queued", sent: "Sent", delivered: "Delivered", opened: "Opened",
  clicked: "Clicked", bounced: "Bounced", complained: "Marked as spam",
  delivery_delayed: "Delayed", failed: "Failed", suppressed: "Suppressed",
};

function nlRecipientRows(details) {
  if (!details || !details.length) return "";
  const rows = details
    .slice()
    .sort((a, b) => String(a.to).localeCompare(String(b.to)))
    .map((d) => `
      <tr>
        <td>${escapeHtml(d.to || "")}</td>
        <td>${escapeHtml(NL_EVENT_LABEL[d.last_event] || d.last_event || "")}</td>
      </tr>`)
    .join("");
  return `
    <div class="table-wrapper" style="margin-top:14px;max-height:240px;overflow-y:auto;">
      <table>
        <thead><tr><th>Recipient</th><th>Latest</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <p style="font-size:12px;color:var(--gray-500);margin-top:8px;">
      Delivered means their mail provider accepted it. It may still be under Promotions or Spam.
    </p>`;
}

// ── Campaign Stats ──
async function nlViewCampaignStats(campaignId) {
  showToast("Loading stats...", "info");
  const data = await apiFetch(`/api/campaign-stats?id=${encodeURIComponent(campaignId)}`);
  if (!data || !data.stats) {
    showToast("Could not load stats", "error");
    return;
  }

  const s = data.stats;
  const openRate = s.total > 0 ? Math.round((s.delivered / s.total) * 100) : 0;

  const detailHtml = `
    <div style="padding:16px;">
      <h3 style="margin-top:0;">Campaign Analytics</h3>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(100px,1fr));gap:12px;margin-bottom:16px;">
        <div class="stat-card"><div class="label">Total</div><div class="value">${s.total}</div></div>
        <div class="stat-card"><div class="label">Delivered</div><div class="value">${s.delivered}</div></div>
        <div class="stat-card"><div class="label">Clicked</div><div class="value">${s.clicked}</div></div>
        <div class="stat-card"><div class="label">Bounced</div><div class="value">${s.bounced}</div></div>
        <div class="stat-card"><div class="label">Complained</div><div class="value">${s.complained}</div></div>
      </div>
      <p style="font-size:13px;color:var(--gray-500);">Delivery rate: ${openRate}%</p>
      ${s.total - s.delivered > 0 ? `
        <button class="btn btn-sm btn-secondary" onclick="nlResendCampaign('${escapeHtml(campaignId)}')">
          Resend to ${s.total - s.delivered} undelivered
        </button>
      ` : '<p style="font-size:13px;color:var(--green-600);">All emails delivered!</p>'}
      ${nlRecipientRows(data.eventDetails)}
    </div>
  `;

  // Show in a modal-like overlay
  document.getElementById("modal-title").innerHTML = "Campaign Stats";
  document.getElementById("modal-message").innerHTML = detailHtml;
  document.getElementById("modal-confirm-btn").style.display = "none";
  document.getElementById("modal-overlay").classList.add("active");
}

async function nlResendCampaign(campaignId) {
  closeModal();

  // First do a dry run
  showToast("Checking undelivered...", "info");
  const dryRun = await apiFetch("/api/campaign-resend", {
    method: "POST",
    body: JSON.stringify({ campaignId }),
  });

  if (!dryRun) return;

  if (dryRun.dryRun && dryRun.undelivered > 0) {
    openModal("Resend Campaign", `${dryRun.delivered} delivered, ${dryRun.undelivered} undelivered. Resend to undelivered recipients?`, async () => {
      // Need the HTML body — get it from the compose editor or ask user to load a template
      const htmlBody = nlGetHtml();
      if (!htmlBody) {
        showToast("Load the email template in the composer first, then retry", "error");
        return;
      }
      const result = await apiFetch("/api/campaign-resend", {
        method: "POST",
        body: JSON.stringify({ campaignId, htmlBody }),
      });
      if (result) {
        showToast(result.message || "Resent!", "success");
        nlLoadCampaigns();
      }
    });
  } else {
    showToast(dryRun.message || "All delivered!", "info");
  }
}

// ── Retry Queue ──
async function nlLoadRetries() {
  const data = await apiFetch("/api/newsletter-retry");
  const container = document.getElementById("retries-list");
  const badge = document.getElementById("retry-badge");

  if (!data || !data.retries || data.retries.length === 0) {
    container.innerHTML = '<p class="empty-state">No pending retries.</p>';
    if (badge) { badge.style.display = "none"; }
    return;
  }

  if (badge) {
    badge.textContent = data.retries.length;
    badge.style.display = "";
  }

  container.innerHTML = `
    <div class="table-wrapper">
      <table>
        <thead><tr><th>Subject</th><th>Failed</th><th>Retries</th><th>Original Date</th><th></th></tr></thead>
        <tbody>
          ${data.retries.map((r) => `
            <tr>
              <td>${escapeHtml(r.subject)}</td>
              <td>${r.failedRecipients.length}</td>
              <td>${r.retryCount}</td>
              <td>${new Date(r.originalSentAt).toLocaleString()}</td>
              <td>
                <button class="btn btn-sm btn-primary" onclick="nlRetryOne('${escapeHtml(r.id)}')">Retry</button>
              </td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

async function nlRetryOne(retryId) {
  showToast("Processing retry...", "info");
  const data = await apiFetch("/api/newsletter-retry", {
    method: "POST",
    body: JSON.stringify({ retryId }),
  });
  if (data) {
    showToast(data.message || "Retry processed!", "success");
    nlLoadRetries();
    nlLoadCampaigns();
  }
}

async function nlRetryAll() {
  openModal("Retry All", "Process all pending retries?", async () => {
    showToast("Processing retries...", "info");
    const data = await apiFetch("/api/newsletter-retry", {
      method: "POST",
      body: JSON.stringify({}),
    });
    if (data) {
      showToast(data.message || "All retries processed!", "success");
      nlLoadRetries();
      nlLoadCampaigns();
    }
  });
}

// ── Subscribers (in newsletter context) ──
async function loadSubscribers() {
  const filter = document.getElementById("subscriber-filter").value;
  const url = filter ? `/api/subscribers?filter=${filter}` : "/api/subscribers";
  const data = await apiFetch(url);
  const tbody = document.getElementById("subscribers-body");
  const countsEl = document.getElementById("subscriber-counts");

  if (!data || !data.subscribers) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty-state">No subscribers found.</td></tr>';
    return;
  }

  // Show counts
  if (data.counts && countsEl) {
    countsEl.innerHTML = `
      <span>Total: <strong>${data.counts.total}</strong></span>
      <span>Active: <strong>${data.counts.active}</strong></span>
      <span>Unsubscribed: <strong>${data.counts.unsubscribed}</strong></span>
      <span>Founding: <strong>${data.counts.founding}</strong></span>
      <span>Donors: <strong>${data.counts.donor || 0}</strong></span>
    `;
  }

  tbody.innerHTML = data.subscribers.map((s) => `
    <tr>
      <td>${escapeHtml(s.email)}</td>
      <td>${escapeHtml((s.firstName || "") + " " + (s.lastName || "")).trim()}</td>
      <td><span class="tier-badge tier-${s.tier || "subscriber"}">${s.tier || "subscriber"}</span></td>
      <td>${s.preferences || "all"}</td>
      <td>${new Date(s.subscribedAt).toLocaleDateString()}</td>
      <td><span class="status status-${s.unsubscribed ? "error" : "sent"}">${s.unsubscribed ? "Unsubscribed" : "Active"}</span></td>
      <td>
        <div class="btn-group">
          <button class="btn btn-sm btn-outline" onclick="openSubscriberEdit('${escapeHtml(s.email)}', '${escapeHtml(s.firstName || "")}', '${escapeHtml(s.lastName || "")}', '${s.tier || "subscriber"}', '${s.preferences || "all"}')">Edit</button>
          <button class="btn btn-sm btn-danger" onclick="removeSubscriber('${escapeHtml(s.email)}')">Remove</button>
        </div>
      </td>
    </tr>
  `).join("");
}

function openSubscriberEdit(email, first, last, tier, pref) {
  document.getElementById("sub-edit-old-email").value = email;
  document.getElementById("sub-edit-email").value = email;
  document.getElementById("sub-edit-first").value = first;
  document.getElementById("sub-edit-last").value = last;
  // A tier with no matching <option> would leave the select on "" and
  // saving would wipe the real value, so carry it in as its own option.
  const tierEl = document.getElementById("sub-edit-tier");
  tierEl.value = tier;
  if (tierEl.value !== tier) {
    tierEl.add(new Option(tier, tier));
    tierEl.value = tier;
  }
  document.getElementById("sub-edit-pref").value = pref;
  document.getElementById("subscriber-edit-overlay").classList.add("active");
}

function closeSubscriberEdit() {
  document.getElementById("subscriber-edit-overlay").classList.remove("active");
}

async function saveSubscriberEdit() {
  const oldEmail = document.getElementById("sub-edit-old-email").value;
  const newEmail = document.getElementById("sub-edit-email").value.trim();
  const firstName = document.getElementById("sub-edit-first").value.trim();
  const lastName = document.getElementById("sub-edit-last").value.trim();
  const tier = document.getElementById("sub-edit-tier").value;
  const preference = document.getElementById("sub-edit-pref").value;

  const data = await apiFetch("/api/subscriber-edit", {
    method: "POST",
    body: JSON.stringify({ oldEmail, newEmail, firstName, lastName, tier, preference }),
  });

  if (data) {
    showToast(data.message || "Updated!", "success");
    closeSubscriberEdit();
    loadSubscribers();
  }
}

async function removeSubscriber(email) {
  openModal("Remove Subscriber", `Remove ${email} from the subscriber list? This cannot be undone.`, async () => {
    const data = await apiFetch("/api/subscribers", {
      method: "DELETE",
      body: JSON.stringify({ email }),
    });
    if (data) {
      showToast("Subscriber removed", "success");
      loadSubscribers();
    }
  });
}
