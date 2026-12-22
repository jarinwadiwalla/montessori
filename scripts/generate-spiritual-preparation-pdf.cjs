// The Spiritual Preparation of the Guide: a reading and a reflection for the
// Collective's winter break.
//
// Built the same way as the family guidelines PDF: HTML printed by headless
// Chrome, which handles type and page breaks far better than a PDF library.
//
// This one is in the clay palette, not the old dark purple. The brand moved
// on 2026-12-13 and this is the first new member-facing document since.
//
//   node scripts/generate-spiritual-preparation-pdf.cjs
//
// The output is deliberately NOT in public/downloads. This is a members'
// benefit, so it belongs in the Collective library behind the member login,
// not on a public URL anyone can find.

const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const OUT_DIR = path.join(ROOT, "My Files", "Collective Break 2026");
const OUT = path.join(OUT_DIR, "Spiritual Preparation of the Guide.pdf");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

// --- the clay palette ------------------------------------------------------
const CLAY = "#d0905b";
const CHOCOLATE = "#3e312a";
const BODY = "#4a3f35";
const MUTED = "#6e5d50";
const TINT = "#f0dfcf";
const RULE = "#e4d3c2";

const logo =
  "data:image/png;base64," +
  fs.readFileSync(path.join(ROOT, "public", "images", "logo-chocolate.png")).toString("base64");

// ---------------------------------------------------------------------------
// Content
//
// House style: no em dashes anywhere. En dashes in ranges (12–18) are correct
// and stay.
// ---------------------------------------------------------------------------

const TITLE = "The Spiritual Preparation of the Guide";
const EYEBROW = "A reading and reflection for the break";

const EPIGRAPH = {
  quote: "The real preparation for education is a study of one's self.",
  source: "Maria Montessori, The Absorbent Mind",
};

const OPENING = [
  `Most of our preparation is visible. We prepare the environment, the materials, the
   study and work plans, the seminars, the trips. All of it can be seen, checked and
   improved, and all of it matters.`,
  `Montessori asked for something else as well, and she was blunt about how little the
   visible preparation is worth without it. She called it the spiritual preparation of
   the teacher. She did not mean anything religious. She meant a kind of self-examination
   that no training course can do on your behalf.`,
  `This reading is short on purpose. The reflection at the back is the real work, and the
   break is the only part of the year with room for it.`,
];

const SECTIONS = [
  {
    h: "The two she named",
    p: [
      `Montessori named pride and anger as the adult's obstacles. Not inexperience. Not
       a gap in training. Pride and anger.`,
      `With young children these show up one way. With adolescents they show up in forms
       that are easy to miss, partly because adolescents are so skilled at provoking them.`,
      `Pride at 12 to 18 is rarely arrogance. It is more often the quiet need to be the most
       interesting adult in the room. To have the better answer ready. To be the one who
       turns the difficult student around. The environment slowly becomes a place where our
       competence is on display, and the adolescent becomes the evidence for it.`,
      `Anger is rarely shouting. It is the flicker of taking it personally. An eye roll, a
       shrug, a flat refusal lands somewhere it should not, and for a moment we are not the
       guide. We are someone who has been slighted.`,
      `Her point is not that these feelings are shameful. It is that they stay invisible
       unless we go looking for them, and that they shape the environment more than any
       material in it.`,
    ],
  },
  {
    h: "Observation asks us to empty out",
    p: [
      `We talk about observation as a skill, and it is one. But Montessori treats it as a
       moral act before a technical one.`,
      `To see an adolescent honestly, you have to put down the conclusion you already
       reached about them. Most of us arrived at that conclusion somewhere in the second
       week and have been quietly collecting evidence for it ever since. The young person
       has changed since then. Our notes have not.`,
    ],
    pull: `When did I decide who this person is, and what have I seen since that did not fit?`,
  },
  {
    h: "The adult needs valorization too",
    p: [
      `We build the whole adolescent environment around valorization. The young person needs
       to feel that their work is real and that it matters to someone other than themselves.`,
      `The question worth sitting with over the break is where our own sense of worth comes
       from. If it rests on the adolescent's progress, the relationship quietly inverts.
       They become responsible for how we feel about ourselves. Adolescents sense this
       immediately, and it makes them careful around us, which is the opposite of what the
       environment is for.`,
    ],
  },
  {
    h: "Stepping back is the work",
    p: [
      `With this age the guide's withdrawal is not an absence of work. It is the work. And
       it is the hardest part for anyone who came into this field because they wanted to
       help, which is to say, for nearly all of us.`,
      `Every task we keep is a task they do not get to struggle with. Every answer we supply
       on time is a discovery that does not happen. Stepping back feels like doing less
       right up until the moment you watch what grows in the space you left.`,
    ],
  },
];

const CLOSING = [
  `None of this resolves over a holiday. It is not that kind of work. The point of the
   pages that follow is not to arrive anywhere or to feel better at the end. It is to
   look, honestly, while there is time to.`,
  `Write for yourself. Nobody will ask to see it.`,
];

const PROMPTS = [
  {
    h: "The one who tests me",
    sub: `Name the young person you find hardest right now. Write what you believe to be
          true about them. Then write the date you first believed it.`,
    lines: 7,
  },
  {
    h: "Where pride sits",
    sub: `Think of something in your environment you felt proud of this term. Whose
          achievement was it, honestly? Notice any gap between how you described it to a
          colleague and what actually happened.`,
    lines: 7,
  },
  {
    h: "The flicker",
    sub: `Recall the last time something a student did landed personally. Not the incident,
          the feeling. What did it threaten?`,
    lines: 7,
  },
  {
    h: "What I am still holding",
    sub: `List the things you currently do that an adolescent in your community could do.
          Circle one to hand over in the new term.`,
    lines: 8,
  },
  {
    h: "The adult who prepared me",
    sub: `Not in training. In life. Who were they, what did they actually do, and what of it
          are you still doing?`,
    lines: 7,
  },
];

const SHARE = {
  q: `What did you notice about yourself in the room this term that you would not have
      noticed five years ago?`,
  note: `One question, and the only one meant to leave the page. Bring your answer back to
         the Collective when you are ready. A few sentences is plenty, and there is no
         prize for having it sorted out.`,
};

// ---------------------------------------------------------------------------
// Markup
// ---------------------------------------------------------------------------
const tidy = (s) => s.replace(/\s+/g, " ").trim();
const p = (s) => `<p>${tidy(s)}</p>`;
const writingLines = (n) => `<div class="lines">${'<div class="line"></div>'.repeat(n)}</div>`;

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${TITLE}</title>
<style>
  @page { size: Letter; margin: 0.8in 0.75in; }

  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; box-sizing: border-box; }

  body {
    margin: 0;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif;
    font-size: 10.5pt;
    line-height: 1.6;
    color: ${BODY};
  }

  p { margin: 0 0 0.7em; }
  p:last-child { margin-bottom: 0; }

  /* --- masthead --- */
  .logo { display: block; width: 50px; margin: 0 auto 16px; }

  .eyebrow {
    text-align: center;
    font-size: 8pt;
    letter-spacing: 0.22em;
    text-transform: uppercase;
    color: ${CLAY};
    margin-bottom: 14px;
  }

  h1 {
    font-family: Georgia, 'Times New Roman', serif;
    font-weight: normal;
    font-size: 26pt;
    line-height: 1.2;
    color: ${CHOCOLATE};
    text-align: center;
    margin: 0 0 22px;
  }

  /* --- epigraph --- */
  .epigraph {
    background: ${TINT};
    border-radius: 6px;
    padding: 18px 24px;
    margin: 0 0 24px;
    text-align: center;
  }
  .epigraph q {
    font-family: Georgia, 'Times New Roman', serif;
    font-size: 14pt;
    line-height: 1.4;
    color: ${CHOCOLATE};
    quotes: none;
  }
  .epigraph cite {
    display: block;
    margin-top: 10px;
    font-size: 8.5pt;
    font-style: normal;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: ${MUTED};
  }

  /* --- sections --- */
  h2 {
    font-family: Georgia, 'Times New Roman', serif;
    font-weight: normal;
    font-size: 15.5pt;
    color: ${CHOCOLATE};
    margin: 24px 0 8px;
    page-break-after: avoid;
  }

  .pull {
    font-family: Georgia, 'Times New Roman', serif;
    font-size: 12.5pt;
    line-height: 1.45;
    color: ${CHOCOLATE};
    border-left: 3px solid ${CLAY};
    padding: 2px 0 2px 16px;
    margin: 14px 0 16px;
  }

  .closing { margin-top: 24px; }

  /* --- reflection --- */
  .break { page-break-before: always; }

  .section-head {
    text-align: center;
    margin: 0 0 26px;
  }
  .section-head h2 {
    font-size: 21pt;
    margin: 0 0 6px;
  }
  .section-head .sub {
    font-size: 9.5pt;
    color: ${MUTED};
  }

  .prompt { margin: 0 0 22px; page-break-inside: avoid; }

  .prompt h3 {
    font-family: Georgia, 'Times New Roman', serif;
    font-weight: normal;
    font-size: 13pt;
    color: ${CHOCOLATE};
    margin: 0 0 4px;
  }
  .prompt .q {
    font-size: 9.5pt;
    line-height: 1.5;
    color: ${MUTED};
    margin: 0 0 10px;
  }

  .lines .line {
    border-bottom: 1px solid ${RULE};
    height: 26px;
  }

  /* --- the shared question --- */
  .share {
    background: ${TINT};
    border-radius: 6px;
    padding: 22px 26px;
    margin-top: 10px;
    page-break-inside: avoid;
  }
  .share .label {
    font-size: 8pt;
    letter-spacing: 0.2em;
    text-transform: uppercase;
    color: ${CLAY};
    margin: 0 0 10px;
  }
  .share .q {
    font-family: Georgia, 'Times New Roman', serif;
    font-size: 15pt;
    line-height: 1.38;
    color: ${CHOCOLATE};
    margin: 0 0 12px;
  }
  .share .note {
    font-size: 9.5pt;
    line-height: 1.55;
    color: ${BODY};
    margin: 0;
  }

  .footer {
    margin-top: 26px;
    padding-top: 12px;
    border-top: 1px solid ${RULE};
    text-align: center;
    font-size: 8.5pt;
    color: ${MUTED};
  }
</style>
</head>
<body>

  <img class="logo" src="${logo}" alt="">
  <div class="eyebrow">${EYEBROW}</div>
  <h1>${TITLE}</h1>

  <div class="epigraph">
    <q>${EPIGRAPH.quote}</q>
    <cite>${EPIGRAPH.source}</cite>
  </div>

  ${OPENING.map(p).join("\n  ")}

  ${SECTIONS.map(
    (s) => `
  <h2>${s.h}</h2>
  ${s.p.map(p).join("\n  ")}
  ${s.pull ? `<div class="pull">${tidy(s.pull)}</div>` : ""}`
  ).join("\n")}

  <div class="closing">
    ${CLOSING.map(p).join("\n    ")}
  </div>

  <!-- ---------------- the reflection ---------------- -->
  <div class="break">
    <div class="section-head">
      <h2>The Reflection</h2>
      <div class="sub">Five prompts for the break. Written for yourself.</div>
    </div>

    ${PROMPTS.map(
      (pr) => `
    <div class="prompt">
      <h3>${pr.h}</h3>
      <p class="q">${tidy(pr.sub)}</p>
      ${writingLines(pr.lines)}
    </div>`
    ).join("\n")}
  </div>

  <!-- ---------------- the one to share ---------------- -->
  <div class="break">
    <div class="section-head">
      <h2>One to Share</h2>
      <div class="sub">If you would like to</div>
    </div>

    <div class="share">
      <p class="label">A question for the Collective</p>
      <p class="q">${tidy(SHARE.q)}</p>
      <p class="note">${tidy(SHARE.note)}</p>
    </div>

    ${writingLines(12)}

    <div class="footer">
      The Montessori Adolescent Collective &middot; montessoriforadolescents.com
    </div>
  </div>

</body>
</html>`;

// ---------------------------------------------------------------------------
fs.mkdirSync(OUT_DIR, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mfa-pdf-"));
const htmlFile = path.join(tmp, "spiritual-preparation.html");
fs.writeFileSync(htmlFile, html, "utf8");

execFileSync(
  CHROME,
  ["--headless", "--disable-gpu", "--no-pdf-header-footer", `--print-to-pdf=${OUT}`, `file://${htmlFile}`],
  { stdio: "inherit" }
);

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`Wrote ${OUT} (${(fs.statSync(OUT).size / 1024).toFixed(0)} KB)`);
