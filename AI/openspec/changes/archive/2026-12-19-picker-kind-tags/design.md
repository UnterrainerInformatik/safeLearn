## Context

Two pickers live in `exam/client/handout-picker.js`. `pickHandout` chooses one page and is used by tests, projects, the gradebook's homework and the course's info page. `pickPages` ticks several pages and is used by the lesson log, the curriculum and the lesson plan. Both build the same tree from `treeOf(files)` and render `folderItem` as `<details open={open}>`. `open` is true only while a search is typed. The files come from `corpusFiles()` in `exam/handout.js`: `{ path, folder, name: fileName (with .md), classReadable? }`.

The kind tag of the planning pages is `kindBadge(kind)` in `exam/client/curriculum.js`, an `<abbr class="sl-exam-kind sl-exam-kind-<kind>">` that `css/exam.css` draws grey with a border. The coloured chips are the navigation tree's (`css/sidebar.css`, `.sl-nav-kind[data-kind]`), with `--sl-kind` / `--sl-kind-text` pairs already checked at 4.5:1 on light and dark.

## Goals / Non-Goals

**Goals:** a kind tag on every file in both pickers, one colour scheme for the module's tags and the navigation's chips, and the tree opening where the teacher last chose.

**Non-Goals:** filtering the picker by kind. Remembering per course or per picker. Changing the navigation tree. Moving pages, which stays in `material-names` and the corpus.

## Decisions

### D1 The server reads the kind

`corpusFiles` adds `materialKind` and `label`, both from `parsePageName` on the file name without `.md`, as `pageView` does. `label` is the file name without `.md` and without the ` (KIND)` suffix, with its position kept. The client parses nothing, so the rule stays in one place (`material-names`). `name` stays the full file name, and the search keeps filtering on it.

### D2 One palette, two selectors

The colour pairs move into custom properties that both stylesheets read: `--sl-kind-tech`, `--sl-kind-pres`, `--sl-kind-exe` (EXE and ROUT), `--sl-kind-other`, each with a `-text` partner, defined once in `css/sidebar.css`'s scope or a shared root block, whichever the stylesheet order allows (check that `exam.css` pages also load it, else define the block in both and say so in a comment). `kindBadge` sets `data-kind` like the nav chip, and `.sl-exam-kind[data-kind=…]` takes the pair. The border and the quiet text colour go. Sizes stay those of `.sl-exam-kind`, so cells and lists keep their height.

*Alternative considered:* reusing `.sl-nav-kind`. Rejected, because its selectors hang on `.sl-nav-row` and its hover rules belong to the navigation.

### D3 The remembered folder

A `localStorage` key `safelearn.picker.folder` holds the folder path (`file.folder`, `""` for the top). It is written when `pickHandout` resolves with a path, and when `pickPages` adds pages: the folder of the last added path in tree order. Opening reads it. If any file's `folder` equals it or starts with it plus `/`, every prefix of it is opened. Otherwise `TOPICS` is opened if some file's folder is `TOPICS` or starts with `TOPICS/`. Otherwise nothing is opened. `branch(node, open)` becomes `branch(node, openPaths, prefix)`, with `open` per folder from a `Set` of paths. While a query is typed, every folder is open, as today.

`localStorage` failing (private mode, quota) reads as "nothing remembered" and writes nothing, without an error.

### D4 The row

The file row is the tag, a space, then the label. In `pickPages` the checkbox comes first, in `pickHandout` the button holds tag and label, and the "class can read it" note stays after it. Long labels wrap under the label, not under the tag (flex row with `gap`). The measurements cover 390 px.

## Risks / Trade-offs

- **Red for every unknown kind** (MTST, STST, HW, PROJ) is what the navigation does. Keeping one rule is worth more than a palette per kind, and the letters tell them apart.
- **Shared per browser, not per course**: a teacher who switches between subjects starts in the last subject's folder. One click up is cheap, and per-course memory was not asked for.

## Migration Plan

Deploy; nothing to migrate. Old browsers start with nothing remembered.

## Open Questions

None.
