// Remembering where a signed-out member was headed, so that signing in
// takes them back there (for example, to a message from a notification
// email) instead of to the board.
//
// Plain JavaScript so the node tests can import it as well as the pages.

const KEY = "collective-next";
const MAX_AGE_MS = 24 * 60 * 60 * 1000; // matches the sign-in link's 24 hours

/**
 * Only a path inside the Collective is accepted. Anything else (another
 * site, "//evil.example", a javascript: URL) is ignored, so the parameter
 * can never be used to bounce someone off the site after signing in.
 */
export function safeNext(value) {
  if (typeof value !== "string") return "";
  const v = value.trim();
  if (!v.startsWith("/collective/")) return "";
  if (v.startsWith("//") || v.includes("\\") || /[\u0000-\u001f]/.test(v)) return "";
  if (v.startsWith("/collective/login") || v.startsWith("/collective/verify")) return "";
  return v;
}

/** The login URL that will bring this page back after signing in. */
export function loginUrlFor(path) {
  const next = safeNext(path);
  return next ? `/collective/login/?next=${encodeURIComponent(next)}` : "/collective/login/";
}

/** Keep it for the emailed-link path, which opens in a new tab. */
export function rememberNext(storage, value, now = Date.now()) {
  const next = safeNext(value);
  try {
    if (next) storage.setItem(KEY, JSON.stringify({ next, at: now }));
    else storage.removeItem(KEY);
  } catch {}
  return next;
}

/** Read it once (it is cleared either way) if it is still fresh. */
export function takeNext(storage, now = Date.now()) {
  try {
    const raw = storage.getItem(KEY);
    storage.removeItem(KEY);
    if (!raw) return "";
    const { next, at } = JSON.parse(raw);
    if (!at || now - at > MAX_AGE_MS) return "";
    return safeNext(next);
  } catch {
    return "";
  }
}
