// The email form in front of the Resources page downloads
// (src/components/resources/DownloadGate.astro).
//
// POST /api/resource-signup { firstName, email, file }
//   Adds the person to the subscriber list in the "downloads" group (the
//   form tells them they will hear about new resources), and records which
//   file they took. Someone already on the list keeps their group: a donor
//   or founding member who downloads a guide stays a donor or founding member.
//
// POST /api/resource-signup { email, file, repeat: true }
//   A return visit from a browser that already signed up. Only records the
//   download, and only for an email already on the list; it never adds anyone.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const CREATE_SQL = [
  `CREATE TABLE IF NOT EXISTS resource_downloads (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     email TEXT NOT NULL,
     file TEXT NOT NULL,
     downloadedAt TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_resource_downloads_at ON resource_downloads(downloadedAt)`,
];

export async function ensureResourceDownloadsTable(db) {
  for (const sql of CREATE_SQL) await db.prepare(sql).run();
}

async function logDownload(db, email, file, now) {
  await ensureResourceDownloadsTable(db);
  await db
    .prepare("INSERT INTO resource_downloads (email, file, downloadedAt) VALUES (?, ?, ?)")
    .bind(email, file, now)
    .run();
}

export async function onRequestPost(context) {
  const { env, request } = context;
  const db = env.SITE_DB;

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Please try again." }, { status: 400 });
  }

  // The hidden "website" field is left empty by people and filled by bots.
  // Answer as if it worked, and keep nothing.
  if (body.website) return Response.json({ success: true });

  const email = String(body.email || "").toLowerCase().trim();
  const firstName = String(body.firstName || "").trim();
  const file = String(body.file || "");

  if (!file.startsWith("/downloads/") || file.length > 200) {
    return Response.json({ error: "Unknown download." }, { status: 400 });
  }
  if (!EMAIL_RE.test(email) || email.length > 200) {
    return Response.json({ error: "Please enter a valid email address." }, { status: 400 });
  }

  const now = new Date().toISOString();
  const existing = await db.prepare("SELECT * FROM subscribers WHERE email = ?").bind(email).first();

  if (body.repeat) {
    if (existing) await logDownload(db, email, file, now);
    return Response.json({ success: true });
  }

  if (!firstName) {
    return Response.json({ error: "Please add your first name." }, { status: 400 });
  }
  if (firstName.length > 100) {
    return Response.json({ error: "That name is too long." }, { status: 400 });
  }

  if (!existing) {
    await db
      .prepare(
        "INSERT INTO subscribers (email, firstName, lastName, subscribedAt, tier) VALUES (?, ?, '', ?, 'downloads')"
      )
      .bind(email, firstName, now)
      .run();
  } else if (existing.unsubscribed) {
    // They unsubscribed before, and have now agreed again on this form.
    await db
      .prepare(
        "UPDATE subscribers SET unsubscribed = 0, resubscribedAt = ?, firstName = COALESCE(NULLIF(firstName, ''), ?) WHERE email = ?"
      )
      .bind(now, firstName, email)
      .run();
  } else if (!existing.firstName) {
    await db.prepare("UPDATE subscribers SET firstName = ? WHERE email = ?").bind(firstName, email).run();
  }

  await logDownload(db, email, file, now);
  return Response.json({ success: true });
}
