## 1. Name pattern

- [x] 1.1 Add the parser for page and folder names (position, name, kind) and the order of kinds as one exported function set (design D1). Verify with a table-driven test over every scenario of `material-names` "A page's name…" and "A folder's name…".
- [x] 1.2 Add the comparator (positions first and as numbers, then name, subfolders before pages; design D3) and use it in the scan's sort. Verify that the order of the existing `md/` corpus is unchanged before and after (dump the tree's entries once before the change and compare).
- [x] 1.3 Add the grouping of a folder's pages into units, with the rules for a page without a kind (design D2). Verify with a test over every scenario of "Pages with the same position and name are one unit".
- [x] 1.4 Add fixtures to `md/`: a folder with positioned subfolders, units with one, two and three kinds, a page without a kind beside one with a kind, a teacher-only kind, a name with `(Gruppe A)`, a long name, and one file name that exists in two folders. Verify that `npm test`'s corpus checks that count files or attachments still pass with the fixtures in place.

## 2. Navigation tree

- [x] 2.1 Render a folder's pages as unit rows: position column, name linking to the main page, kind links at the right, the open page marked (spec `page-navigation` "one row per unit"). Rows are block elements with padding per depth instead of non-breaking spaces (design D4). Verify in the browser as teacher and as student on the fixtures, including the teacher-only kind.
- [x] 2.2 Show a folder's name without its position and the count of visible pages at any depth at the right. Verify the count for a nested folder as teacher and as student.
- [x] 2.3 Style the rows: hanging indent, kinds and counts right-aligned and muted, touch area of 40 × 32 px for kind links on a coarse pointer. Verify at 250 px and 360 px sidebar width and in a 390 px viewport that no name is cut off and no line starts left of its row.
- [x] 2.4 Update the harness helpers and the existing checks that click tree entries or folders to the new markup. Verify by running only the affected check modules (`SAFELEARN_TEST_CHECKS=…`).
- [x] 2.5 Add the folder line (design D5): `data-path` on folders, the element at the top of the tree, filled on scroll, click scrolls to the folder's head. Verify both scenarios of "The tree names the folder being read".
- [x] 2.6 Split the sidebar into the tree pane and the Content pane (design D6), keep the resize handle over the full height, and adjust the phone overlay in `css/media.css`. Verify the three scenarios of "The Content list scrolls on its own" and "The navigation tree is reachable to its end" at 1440 px and 390 px.
- [x] 2.7 Add a check module for the tree (rows, kind links, counts, folder line, panes) and enter it in `test/coverage-map.json`.

## 3. References

- [x] 3.1 Record each page's wiki links and embeds to notes during the scan, read with code masked as the renderer reads them (design D7). Verify that a rescan of an unchanged corpus reads no file again.
- [x] 3.2 Add the function that returns ambiguous and dead links from the index. Verify on the fixture name that exists twice: a short link is ambiguous, the full-path link is not listed, an embed is listed, a link in inline code is not.
- [x] 3.3 Add the exam module's list of stored handout paths that do not resolve (tests A and B, project handouts, homework handouts) within the session's scope, with candidates by file name (design D8, D9). Verify with a test that renames a fixture folder under a stored path.
- [x] 3.4 Add the correction route in the exam module with its three refusals, logging the path it replaces. Verify every scenario of "The page proposes where a stored path went…", including a test whose sitting has ended.
- [x] 3.5 Add the page `/admin/references` with its data route and client, the stored-path part only when the exam module is mounted, and the third button in the settings menu. Verify the gate for a student and for a teacher in student view.
- [x] 3.6 Add the strings to every language file under `i18n/` with equal keys. Verify with the i18n catalog check.
- [x] 3.7 Add the MCP tool `check_references` and name it in the server's instructions among the tools that only read. Verify the three scenarios of the `mcp-tools` requirement with the MCP test.
- [x] 3.8 Add checks for the page and the correction and enter them in `test/coverage-map.json`.

## 4. Skills

- [x] 4.1 Write the shared reference text: the name pattern as default, and the step "same file name exists → tell the teacher, rewrite existing links to the full path, write own links with full paths" (design D11).
- [x] 4.2 Point `generate-exercise`, `generate-handout`, `generate-homework`, `generate-presentation`, `generate-shorttest`, `generate-test` and `translate-material` at it and change their default names to the pattern. Verify with `test/mcp-skills.test.js` and by reading each skill's README example.

## 5. Documentation

- [x] 5.1 Write `docs-material-names.md` (pattern, what a kind is, order of kinds, units, what the tree shows, the note on file names that end in capitals in parentheses) and link it from `README.md`.
- [x] 5.2 Describe `check_references` in `docs-mcp.md` and the References page where the administration pages are described.
- [x] 5.3 Update `AI/architecture.md` (feature table, component map) and the Purpose of `teacher-admin-pages` in the main spec, which no longer covers read-only pages alone.

## 5a. After the first look on htl.dev

- [x] 5a.1 Mark the name and the kind of its main page together when the pointer is on either.
- [x] 5a.2 Scroll the tree to the open page on load, and when the overlay opens.
- [x] 5a.3 Colour the kinds: `TECH` dark green, `PRES` light green, `EXE` and `ROUT` yellow, the others red.
- [x] 5a.4 Keep the top bar on one line: ellipsis for a long name, the student/teacher switch in the settings menu and closer buttons on a phone.

## 5b. The same through MCP

- [x] 5b.1 Name for a dead link the pages that resemble it, by the words of file name and title, in the list, on the page and in `check_references`.
- [x] 5b.2 Add the MCP tool `correct_handout_path` over the correction the page's button uses.
- [x] 5b.3 Add the core skill `maintain-material`: repair references, rename or move a page, take over finished material.

## 6. Finish

- [x] 6.1 Run the full `npm test` once. After a failure, rerun only the affected checks.
- [x] 6.2 Deploy and look at the tree on htl.dev with `TOPICS/WMC 4` and `WMC 5` open, as teacher and on a phone. Verify that the current names (`JPA (04) Queries (PRES)`) show kind links and shared rows, and that the References page opens.
