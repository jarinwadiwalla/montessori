/**
 * Family Guidelines to Navigate Today's Digital World.
 *
 * The handout families download from /resources/. Jarin writes the copy;
 * everything editable lives in the content block below.
 *
 *   node scripts/generate-family-guidelines-pdf.cjs
 *
 * Rendered by printing HTML through headless Chrome, which is how the first
 * version of this PDF was made. Headings are Georgia and body text is the
 * system sans, matching the site's --font-heading and --font-body, so no
 * fonts need embedding.
 */
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "public", "downloads", "family-guidelines-todays-digital-world.pdf");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

// Site palette, from src/styles/global.css.
//
// Clay since 2026-12-13. This used to be dark purple and lavender; the brand
// moved and this handout, which families download from /resources/, was the
// last public-facing document still carrying the old colours.
//
// CLAY_DEEP rather than the clay itself for links and the eyebrow: plain clay
// (#d0905b) is only about 2.5:1 on this background, which is too faint to read
// as small text. #96552b is the same hue carried darker and clears 5.4:1.
const CHOCOLATE = "#3E312A";   // --color-earth-dark, headings
const CLAY_DEEP = "#96552b";   // --color-clay-deep, links and the eyebrow
const TINT = "#f0dfcf";        // filled panels
const RULE = "#e4d3c2";        // hairlines
const CREAM = "#f6efe8";       // --color-cream, the footer card
const TEXT = "#4A3F35";
const TEXT_LIGHT = "#7D6B5D";

const logo =
  "data:image/png;base64," +
  fs.readFileSync(path.join(ROOT, "public", "images", "logo-chocolate.png")).toString("base64");

// ---------------------------------------------------------------------------
// Content
//
// House style: no em dashes. En dashes in ranges (8–10, 10–12) are correct
// and stay. `a()` builds a link.
// ---------------------------------------------------------------------------
const a = (text, href) => `<a href="${href}">${text}</a>`;

const TITLE = "Family Guidelines to Navigate Today's Digital World";

const LEDE = [
  `From 2019 to 2024, I spent more time with adolescents than with my own family! As a
   Montessori guide, I listened to my students' struggles, dreams, and fears, and I grew
   increasingly worried about what they were having to navigate in today's digital disaster
   of a world.`,
  `The mental health of teens, especially boys, is declining rapidly. Teen boys have higher
   rates of suicide than teen girls. All youth have increasing rates of depression, body image
   issues, and social anxiety since 2010. They are exposed to far too much through social
   media, video games, and pornography. The reason why it is concerning for young people is
   because their brains are so vulnerable and impressionable at this stage.`,
];

const INTRO = [
  `I've been studying the work of leading voices in youth and family mental health, including
   ${a("Dr. Shefali", "https://www.drshefali.com/")} and
   ${a("Dr. Haidt", "https://www.jonathanhaidt.com/")}. Both have released groundbreaking work
   that can guide families through this hard time.`,
  `I believe a huge problem is that parents don't realize the extreme risks our children are
   exposed to, and we aren't educating our children about these risks early enough!`,
  `We live in a society that avoids conversations about sexuality, consent, and normal bodily
   functions. And we live at a time when technology is evolving faster than we can learn it.`,
  `You know all of this, so I won't harp on it. Instead, I want to share what I've learned so
   far and the steps we need to take as a community to make a real impact and protect our
   youth.`,
];

const GUIDELINES = [
  {
    title: "Delay smartphones.",
    body: `Hold off for as long as possible. It's healthiest when a whole group of friends
      commits together, so no child is the only one without a phone.
      ${a("Wait Until 8th", "https://www.waituntil8th.org/")} helps schools and families make
      this pledge together.`,
  },
  {
    title: "No social media before 16.",
    body: `Even without a smartphone, kids can reach social media through tablets and laptops.
      Developing brains aren't ready for the comparison, pressure, and endless scrolling these
      platforms are designed for.`,
  },
  {
    title: "Use blocking software.",
    body: `Install filters that block explicit content on every device in your home. Developing
      brains don't need dopamine-surging content that wires their arousal to violence and
      domination. Some options: install
      ${a("Covenant Eyes", "https://www.covenanteyes.com/")} on your family devices, buy a
      ${a("Gryphon router", "https://gryphonconnect.com/")}, or add
      ${a("Bark Home", "https://www.bark.us/home/")} or
      ${a("Aura", "https://www.aura.com/parental-controls")} to your current router.`,
  },
  {
    title: "Keep devices out of bedrooms.",
    body: `Charge phones, tablets, and laptops overnight in a shared family space. Studies show
      that when phones are in reach or in sight, focus goes down, and that includes sleep!`,
  },
  {
    title: "Talk openly about bodies and sex.",
    body: `Have ongoing, shame-free conversations about body parts, privacy, consent, puberty,
      and internet safety. The goal is to teach self-care, body autonomy, and respect for
      others. Start puberty conversations around age 8, and begin talking about sex by 9. Many
      children first see pornography by age 10–12 (and many earlier!), so it matters that they
      hear about it from you first. ${a("UnHushed", "https://unhushed.org/")} has great sex ed
      resources, and
      ${a("Montessori for Adolescents", "https://montessoriforadolescents.com/wellness-weeks/")}
      gives wellness presentations on all of these topics to schools and individuals.`,
  },
  {
    title: "Conversations instead of punishments.",
    body: `We can't protect our children from coming across explicit content forever. But the
      strongest protection is a child who feels safe coming to you when they see something
      confusing or upsetting. Let them know they will never be in trouble for telling you. If
      you see or hear that they've seen explicit content, don't shame or punish. It's the
      perfect moment for a conversation about it. Example: curiosity is normal, however, what
      we see in porn is often not real and harmful to the brain.`,
  },
  {
    title: "Model healthy tech use.",
    body: `Create phone-free meals and family time, notice your own screen habits, and give
      your children your full presence.`,
  },
  {
    title: "More independence and free play outdoors.",
    body: `Let children walk to a friend's house, run errands, play outdoors, and take
      reasonable risks. Kids need real-world adventure to replace what screens are offering
      them.`,
  },
  {
    title: "Surround them with trusted role models.",
    body: `Help your children build relationships with mentors, coaches, relatives, or guides
      you trust. They need adults outside the family they can turn to.`,
  },
  {
    title: "Teach emotional regulation.",
    body: `Help children recognize and name their emotions, and give them tools for hard
      moments: breathing slowly, walking, journaling, and moving their bodies. Parents can do
      this best by modeling as well.`,
  },
];

const SOURCES = [
  {
    note: "Puberty talks around ages 8–10, with body, privacy and consent talks long before:",
    link: a(
      "Henry Ford Health, &ldquo;Having The Talk With Young Kids&rdquo; (Sept 2025)",
      "https://www.henryford.com/Blog/2025/09/Having-The-Talk-With-Young-Kids"
    ),
  },
  {
    note: "Kids often see porn by age 11, and parents should start by age 8–9:",
    link: a(
      "SheKnows, &ldquo;How to Talk to Kids About Sex&rdquo;",
      "https://www.sheknows.com/parenting/articles/1999005/how-to-talk-to-kids-about-sex/"
    ),
  },
  {
    note: "Short, frequent conversations instead of one big talk:",
    link: a(
      "Choosing Therapy, &ldquo;How to Talk to Your Kids About Sex: An Age-by-Age Guide&rdquo;",
      "https://www.choosingtherapy.com/talk-to-kids-about-sex/"
    ),
  },
];

// ---------------------------------------------------------------------------
// Render
// ---------------------------------------------------------------------------
const p = (s) => `<p>${s.replace(/\s+/g, " ").trim()}</p>`;

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${TITLE}</title>
<style>
  @page { size: Letter; margin: 0.75in 0.7in; }

  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; box-sizing: border-box; }

  body {
    margin: 0;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    font-size: 10.5pt;
    line-height: 1.55;
    color: ${TEXT};
  }

  a { color: ${CLAY_DEEP}; text-decoration: underline; }

  p { margin: 0 0 0.6em; }
  p:last-child { margin-bottom: 0; }

  /* --- masthead --- */
  .logo { display: block; width: 52px; margin: 0 auto 14px; }

  .eyebrow {
    text-align: center;
    font-size: 8pt;
    letter-spacing: 0.22em;
    text-transform: uppercase;
    color: ${CLAY_DEEP};
    margin-bottom: 14px;
  }

  h1 {
    font-family: Georgia, 'Times New Roman', serif;
    font-weight: normal;
    font-size: 25pt;
    line-height: 1.22;
    color: ${CHOCOLATE};
    text-align: center;
    margin: 0 0 18px;
  }

  .rule { border: 0; border-top: 1px solid ${RULE}; margin: 0 0 20px; }

  /* --- opening --- */
  .lede {
    background: ${TINT};
    border-radius: 5px;
    padding: 16px 20px;
    margin-bottom: 16px;
  }

  .intro { margin-bottom: 18px; }

  .signoff {
    font-style: italic;
    color: ${TEXT_LIGHT};
    margin: 0 0 26px;
  }

  /* --- guidelines --- */
  h2 {
    font-family: Georgia, 'Times New Roman', serif;
    font-weight: normal;
    font-size: 17pt;
    color: ${CHOCOLATE};
    text-align: center;
    margin: 0 0 4px;
  }

  .sub {
    text-align: center;
    color: ${TEXT_LIGHT};
    font-size: 9.5pt;
    margin: 0 0 18px;
  }

  .item {
    display: flex;
    gap: 12px;
    padding: 11px 0;
    border-bottom: 1px solid #EDE7E1;
    page-break-inside: avoid;
    break-inside: avoid;
  }
  .item:last-of-type { border-bottom: 0; }

  .num {
    flex: 0 0 23px;
    width: 23px;
    height: 23px;
    border-radius: 50%;
    background: ${CHOCOLATE};
    color: #fff;
    font-size: 9.5pt;
    line-height: 23px;
    text-align: center;
    margin-top: 1px;
  }

  .item h3 {
    font-size: 11pt;
    font-weight: 600;
    color: ${CHOCOLATE};
    margin: 0 0 3px;
  }

  .item .body { flex: 1; }

  /* --- sources --- */
  .sources {
    margin-top: 22px;
    padding-top: 14px;
    border-top: 1px solid ${RULE};
    page-break-inside: avoid;
    break-inside: avoid;
  }

  .sources h3 {
    font-family: Georgia, 'Times New Roman', serif;
    font-weight: normal;
    font-size: 12pt;
    color: ${CHOCOLATE};
    margin: 0 0 8px;
  }

  .sources li {
    font-size: 8.8pt;
    line-height: 1.5;
    color: ${TEXT_LIGHT};
    margin-bottom: 6px;
  }

  .sources ul { margin: 0; padding-left: 16px; }

  /* --- footer --- */
  .footer {
    background: ${CREAM};
    border-radius: 5px;
    padding: 16px 20px;
    text-align: center;
    margin-top: 22px;
    page-break-inside: avoid;
    break-inside: avoid;
  }

  .footer img { width: 26px; display: block; margin: 0 auto 8px; }
  .footer p { font-size: 9.5pt; margin-bottom: 4px; }
  .footer strong { color: ${CHOCOLATE}; }
</style>
</head>
<body>

  <img class="logo" src="${logo}" alt="">
  <div class="eyebrow">Montessori for Adolescents</div>
  <h1>Family Guidelines to Navigate<br>Today's Digital World</h1>
  <hr class="rule">

  <div class="lede">${LEDE.map(p).join("")}</div>
  <div class="intro">${INTRO.map(p).join("")}</div>

  <h2>Ten Family Guidelines</h2>
  <p class="sub">Small, steady steps that protect your children and keep you connected.</p>

  ${GUIDELINES.map(
    (g, i) => `<div class="item">
      <div class="num">${i + 1}</div>
      <div class="body">
        <h3>${g.title}</h3>
        ${p(g.body)}
      </div>
    </div>`
  ).join("")}

  <p class="signoff" style="margin-top:22px">To the future!<br>Jarin Wadiwalla, Montessori for Adolescents</p>

  <div class="sources">
    <h3>Sources</h3>
    <ul>
      ${SOURCES.map((s) => `<li>${s.note} ${s.link}</li>`).join("")}
    </ul>
  </div>

  <div class="footer">
    <img src="${logo}" alt="">
    <p><strong>For detailed conversation guides,</strong> visit
      <a href="https://montessoriforadolescents.com/resources/">montessoriforadolescents.com/resources</a></p>
    <p>Want this conversation at your school? Learn about our wellness presentations at
      <a href="https://montessoriforadolescents.com/">montessoriforadolescents.com</a></p>
  </div>

</body>
</html>`;

// ---------------------------------------------------------------------------
// Print
// ---------------------------------------------------------------------------
if (!fs.existsSync(CHROME)) {
  console.error(`Google Chrome not found at ${CHROME}`);
  process.exit(1);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mfa-pdf-"));
const htmlFile = path.join(tmp, "family-guidelines.html");
fs.writeFileSync(htmlFile, html, "utf8");

execFileSync(
  CHROME,
  [
    "--headless",
    "--disable-gpu",
    "--no-pdf-header-footer",
    `--print-to-pdf=${OUT}`,
    `file://${htmlFile}`,
  ],
  { stdio: "inherit" }
);

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`Wrote ${path.relative(ROOT, OUT)} (${(fs.statSync(OUT).size / 1024).toFixed(0)} KB)`);
