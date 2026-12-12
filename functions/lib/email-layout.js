// The look every automatic email shares: a clay banner with the logo and a
// big chocolate title, an optional photo, a white card, a quiet footer.
//
// Email apps ignore stylesheets, so everything is tables and inline styles.
// The photo is never the only place something is said: many apps hide images
// until the reader asks for them.

const SITE = "https://montessoriforadolescents.com";
const IMG = `${SITE}/images/email`;

export const COLOURS = {
  clay: "#d0905b",
  chocolate: "#3e312a",
  body: "#4a3f35",
  muted: "#6e5d50",
  link: "#96552b",
  cream: "#f6efe8",
  tint: "#f0dfcf",
};
const C = COLOURS;
const SANS = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;";
const SERIF = "font-family:Georgia,'Times New Roman',serif;";

// Style attributes for the pieces inside the card.
export const TEXT = `style="margin:0 0 18px;"`;
export const MUTED = `style="margin:0 0 12px;font-size:14px;line-height:1.6;color:${C.muted};"`;
export const LINK = `style="color:${C.link};"`;

/** The chocolate button. `href` and `label` must already be safe HTML. */
export const button = (href, label) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:28px 0;"><tr>` +
  `<td style="background:${C.chocolate};border-radius:999px;">` +
  `<a href="${href}" style="display:block;padding:16px 32px;font-size:16px;line-height:1.3;font-weight:600;color:${C.cream};text-decoration:none;">${label}</a>` +
  `</td></tr></table>`;

/** A tinted box for the one thing to notice. Arguments must be safe HTML. */
export const highlight = (main, sub = "") =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 24px;"><tr>` +
  `<td style="background:${C.tint};border-radius:14px;padding:22px 26px;">` +
  `<p style="margin:0;${SERIF}font-size:21px;line-height:1.35;color:${C.chocolate};">${main}</p>` +
  (sub ? `<p style="margin:8px 0 0;font-size:15px;line-height:1.5;color:${C.body};">${sub}</p>` : "") +
  `</td></tr></table>`;

const BRANDS = {
  collective:
    `<img src="${IMG}/collective-logo.png" width="215" height="30" alt="The Montessori Adolescent Collective" style="display:block;border:0;color:${C.chocolate};font-size:16px;font-weight:700;">`,
  site:
    `<table role="presentation" cellpadding="0" cellspacing="0"><tr>` +
    `<td style="padding-right:10px;"><img src="${IMG}/heart.png" width="38" height="32" alt="" style="display:block;border:0;"></td>` +
    `<td style="${SANS}font-size:16px;font-weight:700;color:${C.chocolate};">Montessori for Adolescents</td></tr></table>`,
};

const PHOTOS = Object.fromEntries(["eggs", "garden", "harvest", "farm"].map((n) => [n, `${IMG}/${n}.jpg`]));

/**
 * Wrap `body` in the shared look. `heading`, `body` and `footer` must
 * already be safe HTML.
 */
export function emailLayout({ heading, body, brand = "site", photo = "", footer = "" }) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"></head>
<body style="margin:0;padding:0;background:${C.cream};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.cream};"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;table-layout:fixed;">
<tr><td style="background:${C.clay};border-radius:18px 18px 0 0;padding:28px 30px 34px;">
${BRANDS[brand] || BRANDS.site}
<h1 style="margin:30px 0 0;${SERIF}font-size:36px;font-weight:400;line-height:1.14;letter-spacing:-0.5px;color:${C.chocolate};">${heading}</h1>
</td></tr>
${PHOTOS[photo] ? `<tr><td style="background:#ffffff;line-height:0;font-size:0;"><img src="${PHOTOS[photo]}" width="600" alt="" style="display:block;width:100%;height:auto;border:0;"></td></tr>` : ""}
<tr><td style="background:#ffffff;border-radius:0 0 18px 18px;padding:34px 30px 22px;overflow-wrap:anywhere;word-break:break-word;${SANS}font-size:17px;line-height:1.65;color:${C.body};">
${body}
</td></tr>
<tr><td align="center" style="padding:22px 24px;${SANS}font-size:13px;line-height:1.7;color:${C.muted};">Montessori for Adolescents &middot; <a href="${SITE}/" ${LINK}>montessoriforadolescents.com</a>${footer ? `<br>${footer}` : ""}</td></tr>
</table></td></tr></table></body></html>`;
}
