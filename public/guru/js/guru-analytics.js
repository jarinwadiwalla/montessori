/* ── Analytics tab: page views and downloads (from /api/analytics) ── */

const AN_SOURCE_NAMES = {
  direct: "Direct (typed in, bookmark, or app)",
  instagram: "Instagram",
  facebook: "Facebook",
  substack: "Substack",
  linktree: "Linktree",
  google: "Google search",
  bing: "Bing search",
  duckduckgo: "DuckDuckGo",
  email: "Email",
  x: "X (Twitter)",
  linkedin: "LinkedIn",
  pinterest: "Pinterest",
};

function anSourceName(source) {
  if (!source) return "Direct";
  if (source.startsWith("site:")) {
    const p = source.slice(5);
    if (p === "/") return "Your homepage";
    const words = p.replace(/^\/|\/$/g, "").split(/[-/]/).filter(Boolean);
    return "Your " + words.map((w) => w[0].toUpperCase() + w.slice(1)).join(" ") + " page";
  }
  return AN_SOURCE_NAMES[source] || source;
}

function anPageName(path) {
  if (path === "/") return "Homepage";
  return path;
}

function anFileName(path) {
  return path.replace(/^\/downloads\//, "");
}

let _anCountryNames = null;
function anCountryName(code) {
  if (!code) return "Unknown";
  try {
    _anCountryNames = _anCountryNames || new Intl.DisplayNames(["en"], { type: "region" });
    return _anCountryNames.of(code) || code;
  } catch {
    return code;
  }
}

function anMeterRow(label, count, max) {
  const pct = max ? Math.max(2, Math.round((count / max) * 100)) : 0;
  return `<tr><td>${escapeHtml(label)}<div class="an-meter"><span style="width:${pct}%"></span></div></td>
    <td><strong>${count.toLocaleString()}</strong></td></tr>`;
}

function anEmpty(cols, text) {
  return `<tr><td colspan="${cols}" class="empty-state">${text}</td></tr>`;
}

// Fill in days with no visits so the chart shows every day in the range.
function anFillDays(daily, since, days) {
  const byDay = Object.fromEntries((daily || []).map((d) => [d.day, d]));
  const out = [];
  const start = new Date(since + "T00:00:00Z");
  for (let i = 0; i < days; i++) {
    const d = new Date(start.getTime() + i * 86400000).toISOString().slice(0, 10);
    out.push(byDay[d] || { day: d, pages: 0, downloads: 0 });
  }
  return out;
}

function anRenderChart(data) {
  const el = document.getElementById("an-chart");
  // Start the chart on the first day anything was counted, not before.
  let start = data.since;
  let days = data.days;
  if (data.tracking_since && data.tracking_since > data.since) {
    days -= Math.round((Date.parse(data.tracking_since) - Date.parse(data.since)) / 86400000);
    start = data.tracking_since;
  }
  let rows = anFillDays(data.daily, start, Math.max(1, days));
  // A year of daily bars is too thin to read; group into months.
  if (data.days > 90) {
    const months = {};
    rows.forEach((r) => {
      const m = r.day.slice(0, 7);
      months[m] = months[m] || { day: m, pages: 0, downloads: 0 };
      months[m].pages += r.pages;
      months[m].downloads += r.downloads;
    });
    rows = Object.values(months);
  }
  const max = Math.max(1, ...rows.map((r) => r.pages + r.downloads));
  const every = Math.ceil(rows.length / 10);
  el.innerHTML = rows
    .map((r, i) => {
      const total = r.pages + r.downloads;
      const h = Math.round((total / max) * 150);
      const date = r.day.length === 7
        ? new Date(r.day + "-01T00:00:00Z").toLocaleDateString("en-US", { month: "short", timeZone: "UTC" })
        : new Date(r.day + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
      const tip = `${date}: ${r.pages} page view${r.pages === 1 ? "" : "s"}, ${r.downloads} download${r.downloads === 1 ? "" : "s"}`;
      return `<div class="an-bar-col" title="${escapeHtml(tip)}">
        <div class="an-bar" style="height:${h}px"></div>
        <div class="an-bar-label">${i % every === 0 ? escapeHtml(date) : ""}</div>
      </div>`;
    })
    .join("");
}

async function anLoad() {
  const days = document.getElementById("an-days").value;
  const data = await apiFetch(`/api/analytics?days=${days}`);
  if (!data) return;

  document.getElementById("an-stat-pages").textContent = data.totals.pages.toLocaleString();
  document.getElementById("an-stat-downloads").textContent = data.totals.downloads.toLocaleString();
  document.getElementById("an-stat-source").textContent = data.sources[0] ? anSourceName(data.sources[0].source) : "--";
  document.getElementById("an-stat-countries").textContent = data.countries.filter((c) => c.country).length;

  if (data.tracking_since) {
    const since = new Date(data.tracking_since + "T00:00:00Z").toLocaleDateString("en-US", {
      month: "long", day: "numeric", year: "numeric", timeZone: "UTC",
    });
    document.getElementById("an-note").textContent =
      `Counting since ${since}. Real visitors only: bots, link previews and signed-in team members are left out.`;
  }

  anRenderChart(data);

  const signups = data.signups || [];
  document.getElementById("an-signups-count").textContent = signups.length ? `(${signups.length})` : "";
  document.getElementById("an-signups-body").innerHTML = signups.length
    ? signups
        .map(
          (s) => `<tr>
            <td>${new Date(s.downloadedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</td>
            <td>${escapeHtml(s.firstName || "")}</td>
            <td>${escapeHtml(s.email)}</td>
            <td>${escapeHtml(anFileName(s.file))}</td>
          </tr>`
        )
        .join("")
    : anEmpty(4, "No download sign-ups yet in this period.");

  // Downloads, with where each one came from.
  const dlBody = document.getElementById("an-downloads-body");
  if (!data.downloads.length) {
    dlBody.innerHTML = anEmpty(3, "No downloads yet in this period.");
  } else {
    dlBody.innerHTML = data.downloads
      .map((d) => {
        const from = data.download_sources
          .filter((s) => s.path === d.path)
          .map((s) => `${escapeHtml(anSourceName(s.source))} (${s.count})`)
          .join(", ");
        return `<tr><td>${escapeHtml(anFileName(d.path))}</td><td><strong>${d.count}</strong></td>
          <td class="an-sub">${from}</td></tr>`;
      })
      .join("");
  }

  const srcMax = data.sources[0]?.count || 0;
  document.getElementById("an-sources-body").innerHTML = data.sources.length
    ? data.sources.map((s) => anMeterRow(anSourceName(s.source), s.count, srcMax)).join("")
    : anEmpty(2, "No visits yet in this period.");

  const pageMax = data.pages[0]?.count || 0;
  document.getElementById("an-pages-body").innerHTML = data.pages.length
    ? data.pages.map((p) => anMeterRow(anPageName(p.path), p.count, pageMax)).join("")
    : anEmpty(2, "No visits yet in this period.");

  const cMax = data.countries[0]?.count || 0;
  document.getElementById("an-countries-body").innerHTML = data.countries.length
    ? data.countries.map((c) => anMeterRow(anCountryName(c.country), c.count, cMax)).join("")
    : anEmpty(2, "No visits yet in this period.");
}
