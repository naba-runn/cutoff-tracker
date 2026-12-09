# Design: the OMR sheet

Cutoff Tracker looks like an OMR answer sheet: the kind every MIT Manipal
student has filled in. Every mark is a bubble, the class's bubbles make the
distribution, and the grade is read off the sheet. It deliberately avoids the
stock dashboard of rounded grey cards.

The full direction (and the sketch it was built from) is in
`.impeccable/surfaces/`.

## Colour

Tokens live in `app/globals.css` (`:root` and `.dark`). Use the tokens, never
raw hex, in components (the OG image is the one exception: it can't read CSS).

| Role                             | Light     | Dark      | Used for                                         |
| -------------------------------- | --------- | --------- | ------------------------------------------------ |
| Paper (`background`)             | `#fbfaff` | `#141220` | the page                                         |
| Ink (`foreground`)               | `#1d1c22` | `#ecebf3` | body text, timing marks                          |
| Print (`primary`)                | `#6441c2` | `#b6aaff` | box rules, labels, your bubbles, the main button |
| Tint (`secondary`/`muted`)       | `#efebfb` | `#231f37` | hover, quiet panels                              |
| Pencil text (`muted-foreground`) | `#5d5a69` | `#a9a5b9` | secondary text                                   |
| Pencil fill (`pencil`)           | `#8b8898` | `#77738a` | bubbles the class filled in                      |
| Hairline (`border`)              | `#d8d0f1` | `#353050` | row dividers inside a box                        |
| Error (`destructive`)            | `#c4262e` | `#ff8f8f` | errors only                                      |

Violet is the only accent. It marks print and "you", nothing decorative.
All text pairs pass WCAG AA (measured ratios are in the comments in
`globals.css`).

## Type

- **Barlow** (`font-sans`): everything. Modelled on DIN, the lettering of
  printed forms and answer sheets. Headings at 800 weight; the subject title
  is 28px. Numbers are tabular site-wide.
- **Barlow Condensed** (`font-label`, the `.print-label` class): the small
  uppercase labels printed inside boxes ("SEMESTER", "LIKELY GRADE") and box
  headings, 13px. Always print colour, 0.08em tracking.
- Barlow runs small, so `text-sm` is 15px (set in `globals.css`); body is
  16px. Only axis ticks use 12px.

## Shapes

- **Boxes are square.** All radius tokens are 0. A box is a 2px print-colour
  rule (`border-2 border-primary`); rows inside it are divided by hairlines.
  No shadows.
- **Bubbles are the only round thing**, and the only mark for choosing and
  for data (`<Bubble>` in `components/omr.tsx`):
  - empty: a print-colour outline (an option you haven't picked)
  - `fill="class"`: pencil grey (other students' submissions)
  - `fill="you"`: solid print colour (your choice, your total)
- **Timing marks** (`.sheet::before`) run down the left edge of every page.

## Pieces

- `SheetHeader` (`components/site-wordmark.tsx`): the header box on every page,
  with an optional `FieldRow` of Semester / Branch / Credits under it.
- `FieldRow` (`components/omr.tsx`): a row of labelled boxes; also the headline
  stats (Mean / Median / Submissions).
- `DigitBoxes` (`components/your-result.tsx`): a total as `[0][7][1]`.
- `GradeChips` (`components/predicted-cutoffs.tsx`): cutoffs as printed chips;
  yours filled.
- `GradeBubbles` (`components/grade-bubbles.tsx`): the grade a student got,
  A+ to F, as one boxed row of seven lettered bubbles (radio buttons
  underneath). Used in the marks form and in `GradeEntry`, the "Results
  out? Add your grade" box, after results.
- `MarksHistogram`: columns of bubbles on a 0–100 axis, with a screen-reader
  table of the same numbers. No chart library.
- Buttons: 44px+ tall, square. Main action solid print; others outlined.

## Motion

One authored motion: a bubble you just chose fills left to right like a
pencil stroke (320ms, `data-stroke`). It is off under
`prefers-reduced-motion`. Nothing else animates beyond colour changes.

## Don'ts

Rounded cards, grey filled tiles, gradients, shadows, emoji icons, a second
accent colour, eyebrow text above headings, coloured side bars.
