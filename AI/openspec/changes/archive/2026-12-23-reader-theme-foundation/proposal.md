## Why

The reader is what students look at every day, on a laptop, a tablet or a phone, and it is the weaker half of the product. Screenshots of 2026-12-23 at 1440, 820 and 390 px (`AI/ui-review/shots/png/reader-before/`) show text that touches the screen edge on a phone, a settings menu without labels that the page shines through, search results that print raw Markdown, a sidebar that covers the text without dimming it, and buttons that stay white in the dark theme. The reader's stylesheets name colours directly and switch the dark theme rule by rule, so none of this can be fixed in one place, and a second look cannot be offered at all.

Gerald chose the look "Tabellenbuch" from four sketches on 2026-12-23. The static mock `.impeccable/mocks/reader/tabellenbuch.html` and its renderings in `AI/ui-review/shots/png/reader-after/` are the reference for this change.

## What Changes

- The reader's stylesheets take every colour, space and radius from variables. Light and dark are two sets of values, not rules that override each other.
- A theme is a set of values plus a small stylesheet. The reader chooses the theme in the settings menu, as they choose font and light or dark; the choice is stored with their other preferences. "Tabellenbuch" is the first and the default theme.
- A theme covers the frame (top bar, sidebar) and the rendered material. The content of the exam module's pages keeps its own tokens (`--sl-exam-*`) and DESIGN.md.
- The material has a margin at every width and a reading column of limited width. Tables, code, links, quotes, callouts and side-by-side blocks are set in the theme, and none of them widens the page on a phone.
- A single line break in the source keeps breaking the line, as it does today: the material is written that way (lines of ✅ and ❌ without list marks), and `AI/ui-review/shots/png/reader-after/breaks-before-after.png` shows what flowing paragraphs would do to it.
- The sidebar shows a thumb index of the topics of the year being read, each with its colour and number, and the units of the open topic. The page carries its number (topic and unit) in the top bar and at its head.
- Below the width at which the sidebar has a column of its own, it opens as a drawer over a dimmed page and closes by a tap beside it.
- Search results replace the tree while a query stands. A result shows text without Markdown markup, with the query marked, and its unit number and kinds.
- The settings menu is opaque and labelled, in groups: appearance, font, content, language and format, print, account. Log out stands last. On a phone it takes the whole screen and has a Close button.
- The top bar's buttons share one look in both colour schemes, and each has a name.
- The fonts a reader can choose, and the reader's own text size and line spacing, stay as they are.

Not part of this change: the lesson guide in the sidebar (`reader-lesson-guide`), the students' page of tests and results, and the exam module's own pages.

## Capabilities

### New Capabilities

- `reader-themes`: what a theme is, what it covers, how a reader chooses one and where the choice is kept, and the rule that a reader stylesheet names a variable and never a colour of its own.
- `reader-settings-menu`: the groups and labels of the settings menu, its place and size at each width, and how it opens and closes.

### Modified Capabilities

- `reading-legibility`: margins and a limited reading column at every width; tables, code and side-by-side blocks never widen the page; the dark theme is a set of values.
- `page-navigation`: the thumb index of topics, the page number, the sidebar as a drawer over a dimmed page at tablet and phone width.
- `corpus-search`: a result's text is shown without markup and with the query marked; results stand in place of the tree.

## Impact

- `css/main.css`, `topbar.css`, `sidebar.css`, `search.css`, `markdown.css`, `buttons.css`, `callouts.css`, `highlights.css`, `fixes.css`, `flipswitch.css`, `media.css`: rewritten onto variables; a new stylesheet per theme.
- `obsidian.js`: the page shell (top bar, sidebar, settings menu), the search route's snippets.
- `obsidian-page.js`: sidebar drawer, search results, settings menu, theme switch.
- `reader-preferences.js`: one more preference, the theme.
- `i18n/en.json`, `i18n/de.json`: labels of the settings menu and the new controls.
- `DESIGN.md` and `.impeccable/design.json`: a section for the reader beside the teacher area's "Class Register".
- Tests: `test/checks/navigation*.js`, `search*.js`, `legibility.js`, `views.js` address the sidebar, the menu and the search results by their present markup; a static check like `test/exam-css.test.js` for the reader's variables. Layout is measured in Firefox as well.
- `secureLectures`: the same corpus in the new look after the merge; no page's line breaks change.
