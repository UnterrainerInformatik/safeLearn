---
name: SafeLearn
description: A teacher's material as an authenticated website, with classes, gradebook, tests and planning.
colors:
  paper: "#ffffff"
  paper-subtle: "#f1f1f1"
  ink: "#24292e"
  ink-quiet: "#54595d"
  ink-disabled: "#959da5"
  register-blue: "#0969da"
  primary-wash: "#e7f0f9"
  button-face: "#fafbfc"
  field-edge: "#8c959f"
  rule-solid: "#d0d7de"
  week-rule: "#57606a"
  correction-red: "#b42318"
  error-red: "#c0392b"
  warning-amber: "#b35900"
  saved-green: "#2e8b57"
  lesson-next: "#fff3ea"
  open-week: "#eaf2fc"
  week-now: "#fde3cf"
  now-orange: "#c2410c"
  kind-tech: "#1b6e33"
  kind-pres: "#9be29b"
  kind-exe: "#ffd740"
  kind-other: "#c62828"
  brick-sitting: "#7c3aed"
  brick-task: "#0891b2"
typography:
  body:
    fontFamily: "system-ui, -apple-system, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "16px"
    fontWeight: 400
  secondary:
    fontFamily: "system-ui, -apple-system, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "0.9em"
    fontWeight: 400
  small:
    fontFamily: "system-ui, -apple-system, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "0.8em"
    fontWeight: 400
  button:
    fontFamily: "system-ui, -apple-system, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "1em"
    fontWeight: 500
    lineHeight: "20px"
  mono:
    fontFamily: "\"main FiraCode\", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
rounded:
  s: "4px"
  m: "6px"
  l: "8px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "24px"
components:
  button:
    backgroundColor: "{colors.button-face}"
    textColor: "{colors.ink}"
    rounded: "{rounded.m}"
    padding: "5px 12px"
    height: "32px"
  button-primary:
    backgroundColor: "{colors.primary-wash}"
    textColor: "{colors.ink}"
    rounded: "{rounded.m}"
    padding: "5px 12px"
  button-danger:
    backgroundColor: "{colors.button-face}"
    textColor: "{colors.correction-red}"
    rounded: "{rounded.m}"
    padding: "5px 12px"
  field:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.m}"
    padding: "5px 8px"
    height: "32px"
  dialog:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.l}"
    padding: "16px 24px"
  brick:
    textColor: "{colors.ink}"
    rounded: "{rounded.m}"
---

# Design System: SafeLearn

This file records two systems. The sections from Overview to Do's and Don'ts describe the exam module (the teacher area and the students' module pages), whose tokens live in `css/exam.css`. The last section, [The Reader](#the-reader), describes what a reader of the material sees: the frame around every page and the rendered Markdown, whose tokens live in `css/tokens.css`. The presentation has a stylesheet of its own (`css/reveal-theme-moon.css`) and is not described here.

## Overview

**Creative North Star: "The Class Register"**

The teacher area is a register: the book a teacher looks things up in and writes things into. It is sober, dense and dependable. A page shows records, the records can be changed where they stand, and nothing on the page is there for its looks. Colour appears only where it carries meaning: the kind of a piece of material, the state of a lesson by the clock, a warning, a danger.

It is none of these, and a change that moves it towards one is wrong:

- a SaaS dashboard: cards of figures, gradients, wide spacing, marketing looks;
- a playful learning app: mascots, badges, illustrations, animations as a reward;
- a sluggish school portal: nested menus, forms with a Save button, a page change for every step;
- a spreadsheet: raw cells without meaning, everything weighted the same.

**Key Characteristics:**

- Dense, scannable records; the structure of the data is the layout.
- Colour is a sign, never decoration, and never the only sign.
- Every field saves as it changes; there is no Save button.
- Light and dark are equal: every colour has both values.
- The reader's own text size governs; the module sizes itself in `em`.

## Colors

A neutral paper-and-ink ground with one blue for action and focus, and a fixed vocabulary of meaning colours on top.

### Primary

- **Register Blue** (`--sl-exam-accent`, #0969da; dark #58a6ff): links, the focus ring, the edge of a primary button, the slot a dragged brick would land in. Never a large fill.
- **Primary Wash** (`--sl-exam-surface-primary`, #e7f0f9): the face of a primary button.

### Neutral

- **Paper** (`--sl-exam-surface`, #ffffff; dark #1e1e1e): the page and every dialog.
- **Paper Subtle** (`--sl-exam-surface-subtle`, #f1f1f1; dark #2a2a2a): table heads, quiet bands.
- **Ink** (`--sl-exam-text`, #24292e; dark #e6edf3): all text. **Ink Quiet** (#54595d; dark #a2a9b1): secondary text. **Ink Disabled** (#959da5).
- **Field Edge** (#8c959f) for inputs, **Rule Solid** (#d0d7de) for tables and dialogs, **Week Rule** (#57606a) between the weeks of a planning grid.

### Meaning

- **Correction Red** (`--sl-exam-danger`, #b42318): destructive actions. **Error Red** (`--sl-exam-error`, #c0392b): a refusal, a page that is gone.
- **Warning Amber** (#b35900), **Saved Green** (#2e8b57).
- **Lesson by the clock:** only the running or next lesson has a ground of its own, light orange (`--sl-exam-surface-next`, #fff3ea) with its word on a filled mark (`--sl-exam-now`, #a63505); a cancelled one is grey; every other lesson, past or to come, stands on the plain page. The open week's head is light blue (`--sl-exam-surface-open-week`, #eaf2fc).
- **Material kinds**, shared with the navigation tree: TECH dark green (#1b6e33), PRES light green (#9be29b), EXE and ROUT yellow (#ffd740), any other kind red (#c62828). A test's sitting is violet (#7c3aed), a homework or project brick cyan (#0891b2).
- **Competence lanes:** on a curriculum's page the columns of one legal competence stand on a light ground of one hue, from the head down through every block: six hues in turn by the legal competence's place (`--sl-exam-lane-1` to `-6`: blue #dff0ff, rose #ffe7e4, teal #d8f5f4, sand #f7edd8, lilac #f7e8fb, green #e2f4e2; dark #0d2034, #321614, #002626, #291d03, #29182c, #102511), ordered so that two neighbours lie at least a third of the colour circle apart, the seventh the first again. A ground, never a fill: labels and counts keep 4.5:1 on it, boxes and signs 3:1, in the dark mode the ground is darker than the tray. The competences without a legal competence stand on the plain tray. The hairline between two groups and the labels are the second sign; in the narrow list a round swatch stands beside each legal competence's name.

### Named Rules

**The Variable Rule.** A rule in `css/exam.css` names a variable, never a colour of its own. `test/exam-css.test.js` enforces it. A new colour is a new token with a light and a dark value.

**The Second Sign Rule.** Colour is never the only sign. A kind carries its tag, a held entry its ticked box, a past lesson the word "Past" for a screen reader, a dead page its ⚠.

## Typography

**Body Font:** the system sans (`system-ui` and its fallbacks). **Mono Font:** main FiraCode, for code.

One family carries everything. The module sets no display face and no fluid sizes on its working pages.

### Hierarchy

- **Body** (400, 16px at the root): records, labels, fields.
- **Secondary** (`--sl-exam-text-secondary`, 0.9em): crumbs, quiet lines, explanations.
- **Small** (`--sl-exam-text-small`, 0.8em): tags, dates on bricks, counts. The most used size after body.
- **Button** (500, `--sl-exam-size`, line-height 20px; primary 600).
- **Heading on a phone** (`--sl-exam-heading-small`, 1.4em).

**The Two Small Sizes Rule.** Secondary text is 0.9em or 0.8em, through the two tokens. A third small size is drift.

## Layout

- Spacing on a 4px base: 4, 8, 12, 16 and 24px (`--sl-exam-space-1` to `-5`).
- Controls are 32px high (`--sl-exam-control`); a field pads 5px 8px.
- The phone breakpoint is 700px: grids become one block per week, tables fold. Other widths in the stylesheet belong to single pages.
- A planning grid keeps its column of weeks and its head in place while it scrolls.
- Density is the default. Space separates groups; it does not decorate.

## Elevation & Depth

Flat, with tonal layering. Shadow marks only what floats above the page.

**Shadow Vocabulary**

- `0 2px 8px var(--sl-exam-shadow)`: a popover, a menu.
- `0 4px 16px var(--sl-exam-shadow)`: a larger floating panel.
- `0 8px 24px var(--sl-exam-shadow)`: a dialog, over a backdrop of `rgba(0, 0, 0, 0.4)`.
- `inset 0 1px 0 var(--sl-exam-brick-highlight), 0 1px 2px var(--sl-exam-brick-shadow)`: a filled brick at rest, as on the start page; on the planning pages a brick has none. Dragged, it lifts to `0 2px 5px var(--sl-exam-brick-lift)`.
- `inset 5px 0 0 <tone>`: a row's meaning, as a bar at its left edge.

**The Floating Rule.** A shadow means "this floats": a menu, a dialog, a brick being carried. Nothing that lies in the page's flow casts one, the brick's hairline and the open week's card excepted.

## Shapes

- Three radii: 4px (`-s`, small marks and tags), 6px (`-m`, buttons, fields, bricks), 8px (`-l`, dialogs and panels).
- Borders are 1px. A heavier edge is a sign: the 2px rule under a table head, the week rule.
- A dashed edge means provisional or missing: a lesson plan showing through, a page that is gone.

## Components

### Buttons

One look for every action (`button()`, `linkButton()`, `confirmButton()` in `exam/client/frame.js`); a link drawn as a button is identical.

- **Shape:** 6px radius, 1px border, padding 5px 12px, weight 500.
- **Default:** Button Face (#fafbfc) with Ink. **Primary:** Primary Wash with a Register Blue edge, weight 600. **Danger:** Correction Red ink and edge on the default face.
- **States:** hover and active darken the face (0.2s on the background, none on active); focus is a 2px Register Blue outline, 1px off; disabled takes Ink Disabled.

### Fields

- 32px high, 6px radius, Field Edge border, Paper face; the same focus outline as a button.
- A field saves as it changes and says so beside it (saving, saved, refused). An explanation stands beside the field, not in a placeholder.

### Dialogs

- A native `<dialog>`: Paper, Rule Solid border, 8px radius, padding 16px 24px, 24em to 44em wide, over the backdrop.
- A destructive action is confirmed according to its damage (spec `exam-ui-conventions`).

### Tables

- A quiet head on Paper Subtle with a 2px rule below; rows coloured by what they mean, through a tone bar at the left edge.
- A list over several groups (the question pool) has a head row per group on Paper Subtle, which sticks while its rows scroll and carries the group's own action; the column names are then for a screen reader only. A value that is empty for most rows is a mark on the rows that have it, not a column.

### Sheet

The question pool is one sheet: an 8px radius, one Border Strong edge, its parts divided by hairlines instead of frames of their own. Tools stand in its first line, the action that finishes the work in its last, on Paper Subtle, and it ends at the window's lower edge so both stay in view while the parts between them scroll.

### Bricks and Trays (signature)

What the planning pages hold is a brick: a flat tile with a 6px radius, a quiet 1px edge where it can be moved, and the kind's tag on it, a pill whose pale fill alone carries the kind's colour. A curriculum's blocks are trays the bricks lie in; the current week stands open as a card. Outside the planning pages (the start page, a course's next lesson) a brick keeps its translucent fill and faint gloss.

- **Kinds:** TECH, PRES, EXE/ROUT, other, a text (neutral), a sitting (violet), a task (cyan; the due brick told by its word), a page that is gone (neutral with a dashed red edge).
- **States:** held shows its ticked box; grip and menu appear in a chip when pointed at or focused; dragged, the brick lifts and an empty slot opens where it would land; a lesson plan's entry shows through pale, in italics, with a dashed rule.
- **Handling:** grabbed anywhere but its links, buttons and fields; the grip at the left edge serves the keyboard (Alt+Arrow).

## Do's and Don'ts

### Do:

- **Do** take every colour, radius and space from a `--sl-exam-*` token, and give a new colour a dark value.
- **Do** pair every colour sign with a second one: a tag, a mark, a word.
- **Do** keep controls at 32px and name every icon button.
- **Do** put an action at the structure it acts on, and offer Undo for whatever can be taken back.
- **Do** lead an empty state to its next step.
- **Do** keep one wording for one thing, in English and German.
- **Do** respect `prefers-reduced-motion`; motion only confirms a change of state.

### Don't:

- **Don't** add a Save button to a form; a field saves as it changes.
- **Don't** use shadow, gradient or colour for decoration, or build a page out of cards of figures.
- **Don't** add a display typeface, fluid heading sizes or a third small text size to a working page.
- **Don't** add mascots, badges, illustrations or reward animations.
- **Don't** nest menus or send the teacher to another page for a step that fits where they are.
- **Don't** weight every cell the same; a grid shows what matters first.

## The Reader

**North Star: "Tabellenbuch"**, the printed book of tables a technician keeps at the bench: numbered chapters with a coloured thumb index at the edge, one accent per chapter, tables ruled by lines, text set to be read. The frame (top bar, sidebar, settings menu) is the same around the material and around the module's pages; the content of a module page keeps the values of the sections above.

### Colour

- A page has **one accent**: the colour of the numbered folder it lies in, by the folder's position, eight colours repeating (`--sl-topic-1` to `-8`). Outside a numbered folder the accent is a neutral slate (`--sl-topic-none`). It marks the rule over a second-level heading, the head of a table, the page's number, the open page in the tree and the current entry of the Content list. White text on every one of them clears 4.5:1.
- **A course leads by its colour.** Every subject has one of six families (orange, blue, green, violet, pink, teal), the same in every class and year, given automatically and not changeable; `WMC` is orange, `POS` blue. The course's row and its sign below the top bar stand on the family's strong colour (`--sl-course`), always with the subject and class in words. The tabs of its material carry eight tones in turn dark with white text and light with ink (`--sl-tone-1` to `-8`), the ninth tab the first again, and the material view is tinted in its tab's tone. While a course with material is chosen, a page takes its accent from its tab, or the strong colour where no tab lists it, and the folders are neutral slate, so no second family of colours stands beside the first.
- `--sl-accent-deep` is the accent mixed until it can be read as text, `--sl-accent-wash` until it is a ground. Both are computed, so a new topic colour is one value. A light tone has shares of its own, for a pale colour needs more ink to be read and less of itself in a dark ground.
- Ground and text: Paper `#ffffff` / `#14171c`, Ink `#14181f` / `#e6e9ee`, Soft `#56606e` / `#9aa4b2`, Wash `#f3f5f8` / `#1c2027`, Line `#d9dee5` / `#2c323b` (light / dark). Prose clears 7:1 in both schemes.
- Links are blue (`--sl-link`) and underlined, never the accent. The kinds TECH, PRES, EXE keep one filled palette in both schemes, shared with the module's bricks.
- A callout keeps its type's colour in its title, icon and left edge; its ground is the neutral wash.

**The One Look Rule.** Every button of the top bar looks the same. Filled means "on now": the chosen side of a switch, the open settings menu. Violet means a test is open.

### Type and measure

- The reader's own fonts and text size govern: headings are sized in `em` (2.15, 1.55, 1.2, 1), code at 0.9em.
- The reading column is 720px (`--sl-measure`), at most 90 characters a line, with a margin of 40px, 32px at 1024px and below, 20px at 640px and below (`--sl-pad`).
- Nothing widens the page: a table, a code block or a formula scrolls within itself; side-by-side blocks stack at 640px and below.

### Parts

- **Thumb index:** 52px at the left edge, one tab per numbered folder beside the open one, number over a short name; the open one is larger. It is the index of a book, not a menu: it opens the folder in the tree, its head drawn as the open topic's block, and stays on the page.
- **Page number:** folder and position, `3.02`, in the top bar and with the kind above the first heading. No number, no head.
- **Table:** the head on the accent wash under a 3px accent rule, rows parted by lines, no vertical ones.
- **Code:** on the wash behind an accent edge, its language named in small capitals.
- **Drawer:** at 1024px and below the sidebar covers the page's left part over the full height, the rest dimmed and held still.
- **Settings menu:** groups with a small-caps heading, a label left and its control right; the whole screen on a phone. Never an icon without a word.
- **Course row** (readers with a course): on the colour of its subject above the tree, subject large, class beside it. With several courses the whole row is the switch, a chevron at its right the sign of it: it opens a list directly below, over the tree or the material without moving them, each course by subject and class on its own family's colour, 40px high, the one in effect with a check mark. With one course it is a label.
- **Tabs of the material** (a course with a curriculum) stand in the thumb index's place and look like it, coloured by their number; the one without a number has the neutral accent. The open one is larger, a white dot marks the current lesson's.
- **Material view:** over the tree, the tab's number and title on its colour, the pages on its wash. Weeks under small-caps headings; a page as number, name, kind, and at the right its date. Today is the word on ink, planned a word in italics; the open page stands on paper with the accent's bar.
- **Material in the tree:** an ink bar at the row's start on the wash and a ring around the kind that is meant, the same for taught and planned.
- **Line below the top bar:** the wash over the full width, the course as an ink label, then date and period, then before and after. Its height (40px, 64px in two rows at 640px and below) is the same empty and filled, a long name is cut, and it is given back on a page outside the lesson log. Only for readers with a course.
- **Before and after** at a page's end: two outlined cells, the caption saying whether the lesson log or the folder leads; one below the other at 640px and below.
- **Content list:** choosing an entry scrolls to the heading, 0.3 to 0.9 seconds by the distance, slow at the start and the end; the reader's own input ends it, reduced motion goes there at once.
- **Search results** stand where the tree or the material stands, the query marked by ground and underline.

### Rules

- **Do** name a variable of `css/tokens.css` for every colour; a reader stylesheet holds none of its own and no rule for the dark scheme (`test/reader-css.test.js`).
- **Do** give a further theme its own file of values; the parts and their behaviour stay.
- **Don't** give a page a second accent, or use the accent for a state.
- **Don't** let a rule for the material reach an element of the exam module, or the other way round (`css/module-base.css`).
