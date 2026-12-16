## Why

A folder with many pages is a wall in the navigation tree. On secureLectures, `TOPICS/WMC 4` holds 99 pages and `TOPICS/WMC 5` 35. With both open the sidebar is 2831 px high in an 850 px window, every entry is the same blue link, a long name wraps onto a line that looks like an entry of its own, and the page's Content list is pushed three screens down.

Gerald decided on 2026-12-16 to reverse the "no topic subfolders" decision of 2026-12-14: a topic becomes a real folder and leaves the file name. That makes file names short, but no longer unique (`(01) Basics (PRES)` exists in four topics). Obsidian writes the full path for such a name. A file added outside Obsidian (a skill, a script) leaves the existing short links ambiguous, and safeLearn then does not resolve them. A renamed folder also leaves the handout paths stored in the exam database pointing at nothing. Both happen silently today.

## What Changes

- **A documented name pattern.** safeLearn reads a page's file name as `(position) name (KIND).md` and a folder's name as `(position) name`. Position and kind are optional. A kind is a closing parenthesis that holds capital letters only, so `(Gruppe A)` or `(old)` stay part of the name.
- **The navigation tree uses it.**
  - Pages of one folder with the same position and the same name share one row. Their kinds stand at the right as links of their own, in the order PRES, TECH, EXE, then the others by alphabet.
  - A click on the row's name opens the first kind in that order.
  - A page without a kind is a plain link. Next to a sibling with a kind it counts as PRES.
  - A folder shows its name without its position. Entries with a position come first, in the order of their positions.
  - A folder shows the number of pages in it at the right.
  - A name that wraps continues below its own text (hanging indent). Nothing is cut off with an ellipsis.
  - While the tree scrolls, one line at its top names the open folder the topmost entry belongs to.
  - The Content list scrolls on its own, below the tree, and stays in view.
- **A References page** for teachers, next to the two administration pages:
  - the wiki links and embeds that resolve to nothing, split into ambiguous ones (the name exists in more than one folder and the link does not say which) and dead ones;
  - with the exam module on, the stored handout paths of tests, projects and homework that no longer resolve;
  - for such a path, the pages of the same file name as proposed corrections. The teacher applies one with a click. Nothing is corrected without that click.
- **The same lists over MCP**, read-only, so an LLM can check after it renamed or added files.
- **Core skills** (`generate-*`, `translate-material`) use the pattern as their default and keep links resolvable: before a skill writes a file whose name already exists, it rewrites the existing links to that name to full paths.
- **Documentation** of the pattern, the tree and the page.

Nothing in the corpus has to change for this. A corpus without positions and kinds looks as it does today, apart from the counts, the hanging indent, the folder line and the Content list.

## Capabilities

### New Capabilities

- `material-names`: how safeLearn reads a page's and a folder's name into position, name and kind, and which pages belong to one unit row.
- `corpus-references`: the References page and its data: unresolved wiki links and embeds, unresolved stored handout paths, and the proposed correction.

### Modified Capabilities

- `page-navigation`: the tree shows unit rows with kind links, folder counts, hanging indent and the folder line; the Content list scrolls on its own (the sidebar no longer has a single scrollbar).
- `teacher-admin-pages`: the Administration section gets a third button, **References**.
- `mcp-tools`: a read-only tool returns the unresolved references.
- `skill-distribution`: core skills default to the name pattern and never leave a link ambiguous when they add a file.

## Impact

- **Code:** `obsidian.js` (scan, sort, tree, a link index beside the attachment references), `obsidian-page.js` and `css/sidebar.css`, `css/media.css` (tree, folder line, Content pane), `admin/` (page and data route), `exam/` (list of stored paths, the correction route), `middlewares/mcp/corpus-tools.js`, `i18n/` (new strings in every language file), `skills/` (seven skills).
- **Tests:** new fixtures under `md/` for names, rows and duplicate names; checks in `test/checks/`; an exam check for stored paths and the correction; `test/coverage-map.json`.
- **Docs:** a new `docs-material-names.md`, linked from `README.md`; `docs-mcp.md`; `AI/architecture.md`.
- **secureLectures:** no effect until its corpus moves (change `securelectures-topic-folders`, which needs this change deployed first). The current names `JPA (04) Queries (PRES)` already get kind links and shared rows.
- **Bookmarks and URLs:** unchanged. A page keeps its path.
