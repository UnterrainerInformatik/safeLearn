## Context

See proposal.md for the motivation. What shapes the approach:

- **The tree is built on the server** per request in `getDirectoryListingInternal` (`obsidian.js`), from the index sorted once per scan: folder by folder with `localeCompare(…, { sensitivity: "base" })`, subfolders before a folder's own pages. A page is one `<a>` followed by `<br>`, indented with non-breaking spaces. That is why a wrapped name starts at the left edge.
- **A folder is keyed by its full path** (`getCssHashKey`), and `toggleDirList` animates its `max-height`. This stays.
- **The sidebar is one scrolling column** (`#sidebar`, `overflow-y: auto`) holding Home, Search, the tree and the Content list. `page-navigation` requires a single scrollbar today.
- **Wiki links resolve by file name.** `resolveNote` takes the only page of that name, or, when there are several, the one whose path from the corpus root equals the link. Anything else stays unresolved text. Obsidian writes exactly that full path when a name is not unique.
- **The scan already records each page's attachment references** (`extractAttachmentReferences`), and `unreferencedAttachments()` reads them for the administration page. Wiki links to pages are not recorded.
- **The exam module stores corpus paths** in `test.handout_a`, `test.handout_b`, `project_handout.path` and `homework_handout.path`. `handoutResolves` tells per path whether a page stands behind it; the dialogs show such a path red. There is no list over all of them.
- **The administration pages** are mounted whether the exam module is on or off, only with `AUTH=keycloak`, and read process memory only.

## Goals / Non-Goals

**Goals:**
- One parser, used by the sort, the tree and the documentation's examples, so they cannot disagree.
- A corpus without positions and kinds renders with the same entries in the same order as today.
- A teacher finds every reference that broke after a rename in one place and repairs a stored path with one click.

**Non-Goals:**
- Resolving partial paths (`[[JPA/(01) Basics (PRES)]]`). Obsidian writes the full path, and safeLearn keeps resolving what Obsidian writes.
- Showing the parsed name anywhere but the tree. Link texts, search hits, the top bar and the exam dialogs keep the name or path as written.
- Following a rename automatically. The watcher sees a rename as a removal and an addition, and guessing which is which without a person is not safe for a test's handout.
- A filter by kind in the tree.
- Rewriting links in the corpus from the server. The corpus is never written by the server.

## Decisions

**D1 - The pattern.**
- Page: `(<position>) <name> (<KIND>).md`. Folder: `(<position>) <name>`.
- Position: an opening parenthesis, 1 to 3 digits, a closing parenthesis and a space, at the very start. It is compared as a number, so `(2)` stands before `(10)`.
- Kind: a space and a parenthesis holding 2 to 6 capital letters A-Z, at the very end before `.md`. Any such word is a kind. `(Gruppe A)`, `(old)`, `(WMC LANDH)` and `(Test)` are not, and stay in the name. `… (Gruppe A) (STST)` has the name `… (Gruppe A)` and the kind STST.
- A name that would be empty after taking position and kind away is not parsed at all (`(01).md`, `(PRES).md`).
- Three kinds have a rank: PRES, TECH, EXE. Every other kind follows by alphabet. The rank orders the kind links and picks the row's main page.
- *Alternative considered:* a pattern each instance configures. Rejected by Gerald on 2026-12-16: with topics as real folders the pattern is small enough to be safeLearn's own convention.
- *Alternative considered:* a closed list of kinds. Rejected: an instance invents kinds (HW, MTST, STST, PROJ, HAND), and the tree needs none of their meanings.

**D2 - Unit rows.** Pages of the same folder whose position and name are equal (compared exactly) form one row. Rules for a page without a kind:
- alone in its row: a plain link, no kind shown;
- together with pages that have kinds, none of them PRES: it takes the PRES place;
- together with a real `(PRES)` page: it gets a row of its own without a kind, directly after.

The row's name links to its main page (first by rank). Each kind is a link to its own page. The page that is open is highlighted on its kind link; the row's name is highlighted when the open page is the main page or the row has one page.

**D3 - Order.** Inside a folder: subfolders first, then pages, as today. Among subfolders and among rows: those with a position first, by position, then by name; those without a position after them, by name. Name comparison stays `localeCompare` with `sensitivity: "base"`. For a corpus without positions this is today's order. The comparator moves into one function used by the scan's sort.

**D4 - What the tree shows.**
- A folder shows its name without the position. A row shows its position as written (`01`) in a narrow column before the name, so names line up.
- A folder's count is the number of pages inside it at any depth that this reader may see. It is pages, not rows: a teacher thinks of files, and the number then matches Obsidian's.
- Markup: each row becomes a block element with real padding for its depth instead of non-breaking spaces. The name wraps inside its own box, which gives the hanging indent. Kinds and counts sit in a right-aligned box that does not shrink.
- On a device with a coarse pointer every kind link is at least 40 px wide and 32 px high. Rows get higher there. This is why the ellipsis was dropped: a cut name cannot be read on a phone, where there is no hover.
- *Alternative considered:* CSS `text-indent` on the existing links. It cannot carry the right-aligned kinds.

**D5 - The folder line.** One element at the top of the tree pane, shown only while the head of the folder holding the topmost visible entry is scrolled out. It names that folder and its parent (`WMC 4 › JPA`), positions hidden. A click scrolls the folder's head into view. It is filled by the page's script from the folder elements' paths (a `data-path` attribute beside the hash key).
- *Alternative considered:* `position: sticky` on every folder head. With three open levels it stacks three lines, a fifth of a phone's sidebar.

**D6 - Two panes.** The sidebar becomes a column of fixed parts (Home, Search) and two panes: the tree, which takes the remaining height and scrolls, and the Content list, which is as high as its entries but at most 40 % of the sidebar, and scrolls on its own. A page without Content list gives the tree the whole height. The resize handle stays on the sidebar, outside both panes. The requirement "a single vertical scrollbar" in `page-navigation` is replaced: each pane has its own, and the tree is still reachable to its end.

**D7 - The link index.** The scan records, per page, the wiki links and embeds that name a note, read from the text with code masked, the way the renderer reads them. From the index and `mdFilesMap` a function computes two lists:
- *ambiguous:* the name exists more than once and `resolveNote` answers nothing;
- *dead:* the name is neither a page nor an attachment.

Each entry carries the linking page, the link as written and, for an ambiguous one, the candidate paths. Links inside `@@@` blocks count like any other: the page is for teachers. The lists are computed when asked, not at scan time; the corpus is a few hundred pages.

**D8 - Stored paths.** A function in `exam/` returns every stored handout path that does not resolve: what it belongs to (test with group A or B, project handout, homework handout), the class, the title, the path, and the URL of the place where it is edited. It returns only records the session may open in the exam module, by the same scope the module's lists use; an admin gets all. The administration module asks for it only when the exam module is mounted, so `admin/` does not import `exam/` otherwise.

**D9 - The correction.**
- Candidates: every page whose file name equals the stored path's file name. One candidate is offered as a button, several as a choice, none as "no page of this name".
- Applying it is a route of the exam module: it checks that the session may edit the record, that the stored path still does not resolve and that the candidate does, and writes the path. It writes nothing else.
- It is allowed in every state of a test, also after its start: it does not choose other material, it follows the file the teacher chose. The same holds for an ended test, whose solution page reads the path.
- The class's read permission on the new place is not checked here. The dialogs and the start check do that as before, and the page links to them.
- *Alternative considered:* matching by content hash to find the moved file. More code for a case the file name covers; a renamed file is corrected in its dialog.

**D10 - MCP.** One read-only tool `check_references` in `corpus-tools.js` returns both link lists and, with the exam module on, the stored paths with their candidates. There is no tool that applies a correction: where a tool that sets a handout exists (tests, projects), the LLM uses it; anything else is corrected on the page.

**D11 - Skills.** Each core skill that writes material states the pattern as its default name and adds one step before writing: look for a page of the same file name (`list_files`); if there is one, rewrite the existing links to it in the working folder to its full path and write the new links with full paths. The step is worded once in a shared reference text the skills point to.

## Risks / Trade-offs

- [A file name that ends in capitals in parentheses for another reason, e.g. `Vertrag (AGB).md`, gets a kind link `AGB`] → It still opens the page; the name loses nothing but the parenthesis moving to the right. Documented in `docs-material-names.md`.
- [Two scrolling panes on a phone] → The Content pane is capped at 40 % and only as high as its entries; the tree keeps at least 60 %.
- [The dead-link list is long on a corpus with old dead links and nobody reads it] → Ambiguous links stand first and have their own count; dead links are a second group.
- [A correction applied to the wrong file of the same name] → Several candidates are a choice with full paths, never applied by default; the stored path before the correction is written to the server log.
- [The tree's markup changes and breaks checks that click entries] → The checks address entries through the harness's helpers; the task list updates those helpers first.

## Migration Plan

Deploy as usual. No data changes. Rollback is the previous image. secureLectures' corpus keeps working in both forms, so the corpus move (`securelectures-topic-folders`) can follow at any time after this is on htl.dev.
