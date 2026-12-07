---
version: 1
slug: "app-sem-sem-branch-subject-page-tsx"
primary_target: "app/sem/[sem]/[branch]/[subject]/page.tsx"
related_targets: ["app/page.tsx","app/privacy/page.tsx"]
---

# Cutoff Tracker: whole site (subject page, home picker, privacy, footer, link preview)

Mode: Operate. Students arrive from a WhatsApp link on a phone, often at night, to read where their marks put them or to add their own.

Job: pick semester → branch → subject; add marks anonymously (breakdown or total); read the likely grade, the cutoffs, and how the class's marks fall; share the page.
Constraints: keep the name, the bars-and-line logo, violet as the accent, light and dark following the phone. Not a college portal, not a startup ad, not childish; limited, systematic game-like touches are fine. Never slower on a phone.
Unresolved: none.

## Direction contract

THESIS: The site is filled in like an OMR sheet: every mark is a bubble, the class's bubbles make the distribution, and the grade is read off the sheet. It refuses the stock card dashboard of rounded grey boxes.

OWN-WORLD: Violet OMR print (#6441c2; #b6aaff at night) on faintly violet paper (#fbfaff; night sheet #141220). Square printed boxes with 2px print rules and small uppercase Barlow Condensed labels inside them; ovals as the only selection and data mark, pencil-grey when filled by others, solid violet when yours; timing marks along the sheet edge; Barlow (DIN-style form lettering) with tabular figures.

STORY: The student sees which sheet they are on, reads their likely grade boxed large, sees where the class's bubbles fall against the cutoffs, then shares or fills in their own marks.

FIRST VIEWPORT: Subject page at 390px: sheet header box (wordmark, "Unofficial · anonymous") over a field row Semester / Branch / Credits; subject name at 28px; the grade box (64px letter) beside the total in digit boxes and its proof line; the bubble-column histogram on the shared 0–100 axis; cutoff chips with the student's own filled; Share full width in violet. Under 15 submissions the printed marks form leads, with a 15-bubble unlock row. Signature interaction: choosing a semester, branch or grade bubble fills the oval like a pencil stroke, the one authored motion.

FORM: OMR Sheet, the IMPECCABLE'S PICK card (my first-ranked grounded candidate; the roll assigned candidate 5), seed:97db23ce57ca42e2.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
