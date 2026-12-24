## Context

See proposal.md for the motivation. Builds on `reader-topic-tabs` (the rail of tabs, the material view, `exam/client/guide.js`) and on `reader-theme-foundation` (the variables of `css/tokens.css`).

What exists and shapes the approach:

- A course has a free-text `subject`, unique per class without regard to case (`normalizeSubject`, `createCourse`, `updateCourse` in `exam/classes.js`). There is no table of subjects.
- `lessonGuideCourses(db, username, periods)` tells the reader a user's courses synchronously while a page is rendered; `guideOf(req)` in `obsidian.js` picks the chosen one. Which tab lists a page is only known from `GET /exam/api/my/guide`, which the page asks after it is shown (`reader-topic-tabs` design D5).
- A colour reaches an element as `data-sl-topic="1..8|none"`, which sets `--sl-accent`; `--sl-accent-deep` (accent as text) and `--sl-accent-wash` (accent as ground) are mixed from it with a share per scheme, and `--sl-on-accent` is white for all eight folder colours. `<html>` carries `data-sl-topic` of the page's folder; tabs and the view carry it from `topicOf(tab)` in `guide.js`.
- `test/reader-css.test.js` allows a colour value only in the token files and wants a dark value for every colour variable.
- Migrations are numbered SQL files; the next free number is `058` (`exam-one-question-forward` adds one too: whichever is applied second takes `059`).

Gerald's decisions of 2026-12-24 are in the source entry: the colour hangs on the subject, the bar and the sign are strong, tabs and view are tones, a page of the material takes its tab's colour, eight tones in turn dark and light, automatic and not changeable. What he has not confirmed is under "Assumptions".

## Goals / Non-Goals

**Goals:**

- One place that says which family a subject has, stable over classes and years.
- The right family at first paint, with the module still only reached through its optional hook.
- The existing rules that read `--sl-accent`, `--sl-on-accent`, `--sl-accent-deep` and `--sl-accent-wash` keep working; a tone is one more way to set them.

**Non-Goals:**

- A setting, a page or an MCP tool for a subject's colour.
- Colours on the teacher pages, the lesson log page, the gradebook or the top bar's lesson log menu.
- Changing the eight folder colours or the colours of the kinds.
- The switch of the course row (`reader-course-switch`).

## Decisions

**D1 - The family is stored per subject name, in the module's database.** A migration adds `subject_colour (subject TEXT PRIMARY KEY COLLATE NOCASE, family TEXT NOT NULL)`. One idempotent function gives every subject of `course` that has no row its family and is called after the migrations ran and after a course is created or its subject changed. A row is never updated or deleted, so a subject keeps its family when its last course goes and when next year's class is created. Alternative: a hash of the name. Rejected: `WMC` could not be orange, and two of three subjects could collide while three families stay unused. Alternative: a column on `course`. Rejected: the colour would be a course's, and nothing would hold two classes together.

**D2 - Preference first, then the least used family.** A small map in the module names the subjects with a family of preference (`WMC` orange, `POS` and `POSE` blue). Any other subject gets the family with the fewest rows, ties in the order orange, blue, green, violet, pink, teal. The first fill orders the subjects by their number of courses, then by name, so the subjects taught most share last. Alternative: a list per instance in the environment. Rejected: the entry rules out a setting.

**D3 - The hook tells the family; the server renders it.** `lessonGuideCourses` adds `family` per course. For a chosen course `getSideBar` and the page frame write `data-sl-course="<family>"` on `<html>`; the row of the course and the sign of the line below the top bar read `--sl-course` from it. Without a chosen course the attribute is absent.

**D4 - Tones are variables per family, chosen by `data-sl-tone`.** `css/tokens.css` gives each family `--sl-course-<family>` and `--sl-course-<family>-1` to `-8`. `[data-sl-course="<family>"]` maps them to `--sl-course` and `--sl-tone-1` to `-8`; `[data-sl-tone="n"]` sets `--sl-accent: var(--sl-tone-n)` and, for the even tones, `--sl-on-accent` to the ink colour and other shares for `--sl-accent-deep` and `--sl-accent-wash`. `guide.js` writes `data-sl-tone` on tabs, the view and the line into the material where it writes `data-sl-topic` today; the tab without a number keeps `data-sl-topic="none"`. Alternative: compute the tones in the script. Rejected: colours belong to the theme's files (`reader-themes`), and a further theme must be able to give its own.

**D5 - A page starts in the course's colour and is refined to its tab's tone.** For a chosen course with a curriculum the server renders `<html>` without the folder's `data-sl-topic` and the accent falls to `--sl-course`. When the guide's answer arrives, the script sets `data-sl-tone` on `<html>` for a page a tab lists (`page.tab` of the answer). The change stays inside one family. When the answer holds no tab (a curriculum, but no material) or the request fails, the script puts the folder's topic back, which the server renders into a `data-` attribute beside it. Alternative: let the server ask for the tab. Rejected as in `reader-topic-tabs` D5: the students' plan is laid out asynchronously and would put the module on the render path. Alternative: keep the folder's colour until the answer. Rejected: a violet page turning orange is the flash the spec forbids.

**D6 - Folder heads turn neutral by a rule, not by re-rendering.** The server keeps writing `data-sl-topic` on the folders of the tree. A rule under `html[data-sl-course][data-sl-material]` sets their accent to the neutral one; the script sets and clears `data-sl-material` with the answer, the server sets it for a chosen course with a curriculum. The thumb index is hidden in that case already.

**D7 - Text in the accent uses the deep variant.** The page's number, the name of the open page in the top bar and every other accent used as text read `--sl-accent-deep`. For the light tones its share of black is raised in the light scheme, and in the dark scheme it is mixed towards white; the wash share of the light tones is lowered in the dark scheme so the view's ground stays dark enough for the grey text. The values are found with the contrast check of task 3.3, not by eye.

**D8 - The trial tones are the start, three pairs are pulled apart.** Orange and blue start from the tones of the source entry; `WMC` 6 and 8 and `POS` 1 and 7 are changed until they differ, and every family is laid beside the chips of the kinds (red, yellow, the two greens). Green, violet, pink and teal are built the same way: a strong colour, eight tones in turn dark and light.

## Assumptions

Proposed by Claude and confirmed by Gerald on 2026-12-24, after the shots:

- Six families: orange, blue, green, violet, pink, teal. With more subjects one repeats; the name always stands with the colour.
- Folders in the tree are neutral grey while a course with material is chosen.

Decided in this design, beyond the source entry:

- `WMC` is orange through a built-in preference, with `POS` and `POSE` blue (D2).
- A page that no tab lists has the course's strong colour while a course with material is chosen, not its folder's colour and not grey (D5).
- A course without a curriculum colours its row and its sign only.
- The tab without a number stays neutral.
- The lesson log menu of the top bar and the module's pages stay as they are.

## Risks / Trade-offs

- [Built-in subject names in the core] → three names in one map; an instance with other names simply gets the least-used rule. Named under "Assumptions" for Gerald to confirm.
- [48 tones must all differ and all reach 4.5:1 in two schemes] → a unit test computes every pair; the look is judged on the shots before the change is called done.
- [The page's accent shifts from the strong colour to a tone a moment after the paint] → same family, no layout moves; checked on the shots and in Firefox.
- [A light tone next to the yellow chip of `EXE`, or a red-brown tone next to the red chip] → D8; the chips keep their own ground and text.
- [More than six subjects share a family] → least used first; on htl.dev a teacher has few subjects, a student about a dozen courses of which only those with a lesson log count.
- [A renamed subject keeps the old name's row] → harmless; the new name gets its own family by the same rule.

## Migration Plan

The migration creates the table; the first start fills it. No preference changes. Rollback is a revert; the table can stay.
