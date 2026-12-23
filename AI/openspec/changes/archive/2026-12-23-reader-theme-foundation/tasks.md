## 1. Tokens and the static check

- [x] 1.1 Add `css/tokens.css` with every `--sl-*` variable of design D1, light and dark values taken from `.impeccable/mocks/reader/tabellenbuch.html`, and load it before the other reader stylesheets
- [x] 1.2 Add `test/reader-css.test.js` (design D5): colour literals only in token and theme files, every colour variable has a dark value, no `.dark-mode` selector in a reader stylesheet, the required variables are all given; register it in the unit group
- [x] 1.3 Render `data-sl-theme` and `data-sl-scheme` on `<html>` from the preference block (page, document view, module pages), with `th` and `dm` 0/1/2 read as in design D4
- [x] 1.4 Move `css/main.css`, `body.css`, `topbar.css`, `buttons.css`, `sidebar.css`, `search.css`, `media.css`, `fixes.css` onto the variables and delete their `.dark-mode` rules
- [x] 1.5 Move `css/markdown.css`, `callouts.css`, `highlights.css`, `movement.css`, `flipswitch.css` onto the variables and delete their `.dark-mode` rules
- [x] 1.6 Keep `.dark-mode` on the elements that carry it, set from the resolved scheme with a `matchMedia` listener for `system` (design D3); verify a module page and an admin page in dark
- [x] 1.7 Make 1.2 pass; run the unit group

## 2. Scheme and theme as preferences

- [x] 2.1 Store `dm` 0/1/2 and `th` through the existing preference write, for the account and for the cookie; unknown `th` falls back to `tabellenbuch`
- [x] 2.2 Switch scheme and theme without a reload and without moving the reading place; remove the reload from `toggleLightDark()`
- [x] 2.3 Extend `preferenceBaseline` and `setPreferences` in `test/harness.js` for `th` and `dm` 2
- [x] 2.4 Checks: no choice shows "Tabellenbuch"; a stored unknown theme falls back; switching to dark keeps the scroll position and loads no page; an anonymous reader keeps the choice on the next page; the device's scheme is followed (emulated media feature)

## 3. The look of the material

- [x] 3.1 Reading column and margins by `--sl-measure` and `--sl-pad` (design D11), also on `/exam/my`; `.sl-wide` and module pages keep their width
- [x] 3.2 Headings, text, lists, links, quotes, callouts, highlights, footnotes and the properties dialog in the theme, as in the mock
- [x] 3.3 Tables in the theme (head on the accent wash, lines, numbers), scrolling within themselves; measured in Chromium and Firefox at 390 and 1440 px
- [x] 3.4 Code blocks in the theme with the language named, scrolling within themselves; side-by-side blocks stack at 640 px and below; images, formulas, embeds and PDFs never widen the page
- [x] 3.5 Checks in `test/checks/legibility.js`: margins at 390 and 1440 px, at most 90 characters a line at 1920 px with the sidebar folded, document width equals viewport width on the pages with a table, code and side-by-side blocks at 390 and 820 px, a paragraph of four `✅` lines shows four lines, both schemes clear AAA for prose
- [x] 3.6 Add what the checks need to the demo corpus under `md/` (a page with a four-column table, two code blocks side by side and the `✅` lines), without changing existing test pages

## 4. Top bar, thumb index and page number

- [x] 4.1 Compute the open page's numbered folder, its numbered siblings and the page number on the server (design D6, D12); `data-sl-topic` on `<html>`
- [x] 4.2 Render the thumb index in the sidebar with names for assistive technology; an entry opens its folder in the tree and brings its head into view
- [x] 4.3 Style the tree as the mock's `#tree` state: the open numbered folder's head as the block, units with position and kind marks, the open page set apart; kinds keep their specified colours (design D7)
- [x] 4.4 Top bar: one button look in both schemes, a name and a tooltip on every button (new i18n keys), the page number, the tests button coloured only while a test is open
- [x] 4.5 The head of a page: its number and kind above the first heading
- [x] 4.6 Checks in `navigation-tree.js` and `navigation.js`: the index of `navigation-tests` shows its numbered folders and not the unnumbered one, the open one is set apart, a click opens the folder, a folder without a visible page has no entry (student against a teachers-only folder), no index at the root; page number shown and absent; every top bar button has a name

## 5. The sidebar as a drawer

- [x] 5.1 At 1024 px and below: drawer over the full height with a scrim, `inert` on the page behind, focus into the drawer and back to ☰ (design D8)
- [x] 5.2 Close by ☰, scrim, Escape and by following a link
- [x] 5.3 Update the checks that open the sidebar at narrow widths; add: a tap on the scrim closes and follows no link, the page behind does not scroll, the scenarios above 1024 px still hold

## 6. Search results

- [x] 6.1 Strip markup from snippets in the search route, after cutting from the filtered segment (design D9); unit tests for headings, emphasis, code, wikilinks, links, embeds, comments, callouts, directives and for `<b>` staying text
- [x] 6.2 Build results with `textContent` and `<mark>`; mark the query in name, passage and headings without regard to case
- [x] 6.3 Results and tree as two panes in one place; emptying the field shows the tree as it stood
- [x] 6.4 A result of a unit shows its number and kind
- [x] 6.5 Update `search.js` and `search-keyboard.js` where they read snippet text or the tree's place; add checks for the three new requirements

## 7. The settings menu

- [x] 7.1 Rebuild the menu's content in groups with labelled controls (design D10), all texts in `i18n/en.json` and `i18n/de.json`; theme and scheme under appearance; log out and the reader's name last, absent without an identity provider
- [x] 7.2 Opaque, above the Content list; below its button above 640 px and never taller than the viewport; the whole screen with a title and Close at 640 px and below
- [x] 7.3 Close by button, Escape, outside click and Close; focus returns to the settings button; focus stays within while open
- [x] 7.4 Update the checks that drive the menu (`views.js`, `admin-pages.js`, language and format, fonts); add checks for labels, opacity (no Content list text inside the menu's box), the four ways to close, the phone layout and the last line

## 8. Verification and records

- [x] 8.1 Add a step file to `AI/ui-review/shots/` that shoots the built reader in the states of `reader-after/` at 1440, 820 and 390 px, light and dark, in Chromium and Firefox, and the gradebook in the new frame; compare with the mock and fix what differs
- [x] 8.2 Run the affected groups (`unit`, `navigation`, `navigation-tree`, `search`, `search-keyboard`, `legibility`, `views`, `admin-pages`, `rendering`); ask Gerald before a full `npm test`
- [x] 8.3 Write the reader's section of `DESIGN.md` and update `.impeccable/design.json` from the built pages; update `AI/architecture.md` (stylesheets, preferences, static check) and `docs-development.md` (how to add a theme)
- [x] 8.4 Refresh `docs-images/reader-*.png` and the images of README.md that show the reader
