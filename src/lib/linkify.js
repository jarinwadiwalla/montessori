// Split plain text into pieces so web addresses can be shown as links,
// without ever turning the text into HTML. The page builds text nodes and
// <a> elements from these pieces, so a message can never inject markup.
//
// Only http(s) addresses, and ones starting "www.", become links.

const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>"]+/gi;
// Punctuation that usually ends a sentence rather than an address.
const TRAIL_CHARS = ".,;:!?'\")]";

export function linkPieces(text) {
  const s = String(text ?? "");
  const pieces = [];
  let last = 0;
  for (const match of s.matchAll(URL_RE)) {
    let raw = match[0];
    // Drop sentence punctuation from the end, one character at a time,
    // but keep a ")" that closes a "(" inside the address, e.g. a
    // Wikipedia link ending "_(disambiguation)".
    while (TRAIL_CHARS.includes(raw.at(-1))) {
      if (raw.at(-1) === ")" && count(raw, "(") >= count(raw, ")")) break;
      raw = raw.slice(0, -1);
    }
    if (/^(?:https?:\/\/|www\.)$/i.test(raw)) continue; // nothing after it

    const start = match.index;
    if (start > last) pieces.push({ text: s.slice(last, start) });
    const href = /^www\./i.test(raw) ? `https://${raw}` : raw;
    pieces.push({ text: raw, href });
    last = start + raw.length;
  }
  if (last < s.length) pieces.push({ text: s.slice(last) });
  return pieces;
}

function count(str, ch) {
  return str.split(ch).length - 1;
}
