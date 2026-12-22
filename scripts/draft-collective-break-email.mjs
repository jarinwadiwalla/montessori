// Draft of the Collective's winter break email.
//
// It imports the real email helpers the site uses, so the look is the same
// clay layout as every automatic email rather than a hand-copied imitation.
// Edit the copy below and run it again to see the change.
//
//   node scripts/draft-collective-break-email.mjs
//
// It only writes an HTML file. It sends nothing.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { emailLayout, button, highlight, TEXT, MUTED, LINK } from "../functions/lib/email-layout.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = path.join(ROOT, "My Files", "Collective Break 2026");
const OUT = path.join(OUT_DIR, "break-email.html");

const SITE = "https://montessoriforadolescents.com";
const LIBRARY = `${SITE}/collective/resources/`;

// Folder deep links. ?folder=<id> opens that folder directly rather than the
// grid, and the id survives the login page, so a member who has not signed in
// for a while still lands in the right place. Read from the live library on
// 2026-12-22; if a folder is ever deleted and remade these need updating, and
// a stale one shows the grid with a short explanation rather than an error.
const F_GUIDE_PREP = `${LIBRARY}?folder=fold_mtb8zuah-65f0170c6abe`;
const F_COMMUNITY_JOBS = `${LIBRARY}?folder=fold_mtii3men-62b6c16c3d7b`;
const F_BRAIN = `${LIBRARY}?folder=fold_brain_development`;
const PORTAL = `${SITE}/collective/portal/`;
const GALLERY = `${SITE}/collective/gallery/`;

// House style: no em dashes. En dashes in ranges (12–18) are fine.
const SUBJECT = "Something to carry into the break";

const body = `
<p ${TEXT}>Hello everyone,</p>

<p ${TEXT}>The term is done. Before everything goes quiet, I wanted to send you
something to sit with rather than something else to do.</p>

${highlight(
  "Our January meeting is cancelled.",
  "The next gathering is Sunday 7 February. Nothing is wrong, it simply falls in the middle of the break for most of us. I will send the invitation in good time."
)}

<h2 style="margin:30px 0 10px;font-family:Georgia,'Times New Roman',serif;font-size:21px;font-weight:400;color:#3e312a;">A reading, and a reflection</h2>

<p ${TEXT}>I have written a short piece on the spiritual preparation of the guide.
It is the part of Montessori's work for the adult that nobody checks and no course
can do for you, and the break is the only stretch of the year with room for it.</p>

<p ${TEXT}>Behind it are five prompts to write through at whatever pace suits you.
They are honest ones. Nobody will ask to see your answers.</p>

${button(F_GUIDE_PREP, "Open the reading and reflection")}

<p ${MUTED}>That opens the Guide and Assistant Preparation folder directly.
Print it if you would rather write by hand.</p>

<h2 style="margin:34px 0 10px;font-family:Georgia,'Times New Roman',serif;font-size:21px;font-weight:400;color:#3e312a;">One question to bring back</h2>

<p ${TEXT}>The last page holds a single question, and it is the only one meant to
leave the page:</p>

${highlight(
  "What did you notice about yourself in the room this term that you would not have noticed five years ago?"
)}

<p ${TEXT}>I have posted my own answer in the portal, so you are not going first.
A few sentences is plenty. There is no prize for having it sorted out.</p>

${button(PORTAL, "Share your answer")}

<h2 style="margin:34px 0 10px;font-family:Georgia,'Times New Roman',serif;font-size:21px;font-weight:400;color:#3e312a;">Three things already waiting for you</h2>

<p ${TEXT}>The library has grown quietly and I am not sure everyone has been back
since joining. Three worth your time:</p>

<p ${TEXT}><strong><a href="${F_COMMUNITY_JOBS}" ${LINK}>The community jobs.</a></strong> Fourteen written role descriptions,
from animals to communication to the kitchen. If the fourth reflection prompt leaves
you with something you have been holding on to, there is a good chance the job
description for it is already written.</p>

<p ${TEXT}><strong><a href="${F_GUIDE_PREP}" ${LINK}>What is a Seminar.</a></strong> Short, and the clearest thing I have
to hand to someone who is about to run their first one.</p>

<p ${TEXT}><strong><a href="${F_BRAIN}" ${LINK}>Maturation of the Adolescent Brain.</a></strong> The kind of paper we
all mean to read and never quite do. The break is the time.</p>

<p ${TEXT}><a href="${LIBRARY}" ${LINK}>Open the shared library</a></p>

<h2 style="margin:34px 0 10px;font-family:Georgia,'Times New Roman',serif;font-size:21px;font-weight:400;color:#3e312a;">And one photo, if you are willing</h2>

<p ${TEXT}>Our albums are empty, which is a shame, because the environments other
people have built are the thing most of us would travel to see. One photo of yours
would start it. A corner, a shelf, the kitchen, the land. It does not need to be tidy.</p>

${button(GALLERY, "Add a photo")}

<p ${TEXT}>Rest properly. I am glad you are here, and I am looking forward to
February.</p>

<p ${TEXT}>Jarin</p>
`;

const html = emailLayout({
  heading: "Something to carry into the break",
  body,
  brand: "collective",
  photo: "garden",
  footer: `You are receiving this as a member of The Montessori Adolescent Collective.`,
});

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(OUT, html, "utf8");
console.log(`Subject: ${SUBJECT}`);
console.log(`Wrote ${OUT} (${(fs.statSync(OUT).size / 1024).toFixed(1)} KB)`);
