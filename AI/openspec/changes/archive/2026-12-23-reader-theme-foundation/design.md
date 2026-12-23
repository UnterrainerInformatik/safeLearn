## Context

See proposal.md for the motivation. What shapes the approach:

- The reader's chrome is built as strings in `obsidian.js` (`getTopBar`, `getSideBar`, `getContentPane`, the settings menu from line ~4240) and driven by `obsidian-page.js`. Its stylesheets (`css/main.css`, `topbar.css`, `sidebar.css`, `search.css`, `markdown.css`, `buttons.css`, `callouts.css`, `highlights.css`, `fixes.css`, `flipswitch.css`, `media.css`) name colours directly; only `sidebar.css` uses a few variables.
- Dark is a class, `.dark-mode`, that `obsidian-page.js` adds to single elements after load, and rules are written a second time under it. `css/exam.css` and `css/admin.css` also hang their dark values on that class.
- Preferences are one JSON block (`config`) with short keys (`dm`, `sl`, …), kept as a Keycloak user attribute or, without an identity provider, in the cookie `safelearn_config` (`reader-preferences.js`), and read by the server while it renders. `toggleLightDark()` stores `dm` and reloads the page after a second.
- The exam module's pages are rendered inside the same frame. `DESIGN.md` and the `--sl-exam-*` tokens of `css/exam.css` stay as they are (Gerald, 2026-12-23).
- The reference is the static mock `.impeccable/mocks/reader/tabellenbuch.html` (states by hash: `#dark,tree,drawer,search,settings,toc`) and its renderings in `AI/ui-review/shots/png/reader-after/`; the state before is in `reader-before/`. Both folders are ignored by git and exist on Gerald's machine only. The mock also draws the lesson guide; that part belongs to `reader-lesson-guide`. In this change the sidebar shows the tree view of the mock (`#tree`), without the switch and without the line below the top bar.
- The harness is Chromium; Gerald reads in Firefox.

## Goals / Non-Goals

**Goals:**

- One place for every colour, space and radius of the reader, with a light and a dark value.
- A theme is data: a file of values and a small stylesheet, chosen by the reader.
- The look of the mock at 1440, 820 and 390 px, in both schemes, in Chromium and Firefox.

**Non-Goals:**

- Moving `css/exam.css` onto the reader's variables, or changing `DESIGN.md`'s rules for the teacher area.
- The presentation view (`reveal*.css`) and the layout of the document view for print beyond what the shared stylesheets bring.
- A second theme. The mechanism is proven by the static check and by one theme.
- The renderer's line breaks: unchanged, and pinned by a requirement.

## Decisions

**D1 - Variables named `--sl-*`, values in one file per theme.** `css/tokens.css` declares the variables every theme must give (`--sl-paper`, `--sl-ink`, `--sl-soft`, `--sl-line`, `--sl-wash`, `--sl-float`, `--sl-link`, `--sl-mark`, `--sl-accent`, `--sl-accent-deep`, `--sl-accent-wash`, the topic palette `--sl-topic-1` … `-8`, the kinds, the code colours, `--sl-pad`, `--sl-measure`, radii, the shadow) with the values of "Tabellenbuch" as the default. `css/theme-tabellenbuch.css` holds what is the theme's own beyond values (thumb index, chapter block, page number, table head). A later theme is `html[data-sl-theme="x"] { … }` plus its own file. Alternative: reuse `--sl-exam-*` for the reader. Rejected: the teacher area keeps its own design, and one namespace would couple the two.

**D2 - Scheme and theme are attributes of `<html>`, written by the server.** `data-sl-theme` and `data-sl-scheme` (`light`, `dark`, `system`) are rendered from the preference block, so the first paint is right and nothing flashes. Dark values stand under `html[data-sl-scheme="dark"]` and, for `system`, under the same selector inside `@media (prefers-color-scheme: dark)`; to avoid writing the values twice the dark block is one rule list applied by both selectors (`:is(…)` with a custom-property toggle, or a generated second block from the same source - to be chosen at implementation, the static check accepts either). Alternative: `light-dark()`. Rejected for now: it would bind the choice to `color-scheme` only, which is workable, but the existing `.dark-mode` consumers need a class anyway (D3).

**D3 - `.dark-mode` stays as a signal for the module, not for the reader.** `obsidian-page.js` keeps putting `.dark-mode` on the elements that carry it today, now from the resolved scheme (a `matchMedia` listener for `system`), so `css/exam.css` and `css/admin.css` work unchanged. No reader stylesheet may select on it after this change; the static check refuses it.

**D4 - Preferences: `dm` gains the value 2, a new key `th`.** `dm`: 0 light, 1 dark, 2 the device's. A block without `dm` behaves as today. `th`: the theme's name; unknown or missing means `tabellenbuch`. Changing either sets the attribute at once and stores the block; the reload in `toggleLightDark()` goes. The cookie stays far below its 3 KB bound.

**D5 - A static check for the reader's stylesheets**, `test/reader-css.test.js`, on the model of `test/exam-css.test.js`: no colour literal (hex, `rgb`, `hsl`, named) outside `css/tokens.css` and the theme files; every colour variable has a dark value; no selector with `.dark-mode` in a reader stylesheet; the variables a theme must give are all given. It is a unit test and runs without a browser.

**D6 - Topic colour and thumb index are computed by the server from the tree it already builds.** For the open page, take the nearest ancestor folder with a position (`parseFolderName`); its siblings with a position are the index. Colour = `--sl-topic-((position - 1) mod 8 + 1)`; the page gets `data-sl-topic` on `<html>` and a rule maps it to `--sl-accent*`. The listing is the permission-filtered one, so a folder without a visible page never appears. Short form of a name: its first five letters in capitals; the full name is the `aria-label` and `title`. Alternative: colour per folder name by hash. Rejected: positions are stable, readable and already the teaching order.

**D7 - The tree stays the tree.** The mock's rail (the open topic as a coloured block with its units below) is the existing tree opened at the open page, restyled: the head of the open numbered folder becomes the block, and the existing folder line (`.sl-folder-line`) keeps naming the folder when the head scrolls away. No requirement of `page-navigation` about the tree changes. The kinds keep the colours their requirement names (TECH dark green, PRES light green, EXE and ROUT yellow, others red); the blue and orange of the mock are not adopted. Kinds are outlined marks, topics are filled tabs with a number, so the two colour systems do not read as one.

**D8 - The drawer is the existing overlay with a scrim.** At 1024 px and below (the breakpoint `media.css` already uses) `#sidebar` becomes `position: fixed` over the full height, a sibling scrim element dims the page, `#markdown-content` and the top bar's other controls get `inert` while it is open, focus moves to the search field and returns to ☰. The search checks open the sidebar through ☰ today and keep doing so.

**D9 - Search: the server sends plain text, the page marks.** The route strips markup from the snippet after cutting it from the filtered segment (heading marks, emphasis, backticks, `[[…]]` and `[…](…)` to their text, embeds, comments, callout heads, `##fragment`-style directives). The page builds each result with `textContent` and `<mark>` elements around case-insensitive occurrences of the query; no `innerHTML`. Results and tree are two panes in one place, shown by a class on the sidebar, so the tree's scroll position and open folders survive a query untouched. The keyboard model of `corpus-search-keyboard` does not change.

**D10 - The settings menu is rebuilt in place.** `#topdown-menu` keeps its id and its toggle; its content becomes groups with headings and labelled controls (segmented buttons for two or three choices, switches for on/off, selects for the fonts and the theme). The existing handlers (`navFontChange`, `fontSmaller`, `toggleViewOptional`, …) stay; new labels come from `i18n/*.json` under `app.menu.*`. The flip switches of `flipswitch.css` give way to the labelled switch; the teacher switch in the top bar keeps its place and gets the frame's look. Escape, outside click and focus return are added in `obsidian-page.js`.

**D11 - Reading column and margins by two variables.** `--sl-measure` (720 px, replacing the `830.67px` of `markdown.css`) and `--sl-pad` (40 / 32 / 20 px at >1024 / ≤1024 / ≤640). `.sl-wide` and the module's pages keep their own width. Tables stay `display: block` with `overflow-x: auto` and `max-width: 100%` (no wrapper element, so the renderer and the checks on table markup are untouched); the Firefox case of 2026-12-17 is measured again. Code blocks and tables bleed to the screen edge on a phone, as in the mock.

**D12 - Page number.** `<folder position>.<unit position, two digits>` from `material-names.js`, rendered by the server into the top bar and into a line at the head of the page that also names the kind. No heading numbers: the material skips levels (a `###` directly under `#`), which CSS counters would number `0.1`.

**D13 - DESIGN.md gains a reader section after the build**, written from what was built, beside "The Class Register"; `.impeccable/design.json` follows. A screenshot of the gradebook in the new frame, light and dark, is taken before the change is called done.

## Risks / Trade-offs

- [The browser checks address today's markup of sidebar, search results and menu] → Keep ids and the classes the checks use where the structure allows (`#searchField`, `#searchResults`, `#sidebar-dirlist`, `.topbar-burger`, `.topdown-menu-chevron`); change checks only where behaviour changes (drawer, menu, snippet text), and run the affected groups (`navigation`, `navigation-tree`, `search`, `search-keyboard`, `legibility`, `views`, `admin-pages`) before asking for a full run.
- [Preferences live on shared demo accounts] → `preferenceBaseline` in `test/harness.js` gains `th` and the new `dm` value; checks set what they depend on.
- [A look accepted on Chromium breaks in Firefox] → The driver in `AI/ui-review/shots/` shoots the built pages in both; tables and the grid of the frame are measured in Firefox headless.
- [The frame in "Tabellenbuch" beside the module's register blue] → D13's screenshot; if the two clash, the frame's neutral accent is used on module pages (they lie in no numbered folder, so this is already the rule).
- [`:is()`/duplicated dark block drifts] → the static check compares the two.
- [Eight colours for more than eight topics] → colours repeat after eight; the number is the sign that tells them apart.
- [Size of the change] → Tasks are ordered so that each group leaves a working reader: tokens first with no visible change intended, then the look, then structure.

## Migration Plan

No data migration: a stored block without `th` or with `dm` 0/1 reads as before. Rollback is a revert; a stored `dm: 2` or `th` is then ignored by the old code (`dm` 2 is read as "not 0", i.e. dark - acceptable for a rollback). secureLectures receives the change by the usual merge; no content changes.

## Open Questions

- The exact eight topic colours in the dark scheme (tabs keep their light values in the mock; whether they are dimmed is decided on the built page).
