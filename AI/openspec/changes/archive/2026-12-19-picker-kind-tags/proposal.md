Source: AI/open-proposals.md — **Farbige Art-Tags im Seiten-Picker, TOPICS aufgeklappt** (category "UI/UX Lehrer-Bereich")

## Why

The dialogs in which a teacher chooses corpus pages show bare file names: a presentation, an exercise and a technical page look alike until the name is read to its end. The navigation tree already shows each page's kind (PRES, EXE, TECH, …) as a coloured chip. The planning pages show it as a grey tag (`kindBadge`). The tree also starts fully closed, so every pick begins with opening `TOPICS/` and the subject's folder by hand (secureLectures' layout `TOPICS/<subject>/(NN) <topic>/…`). Gerald asked for both on 2026-12-18 and decided on 2026-12-19: tags in every page picker, and the tree opened at the folder last chosen from, falling back to `TOPICS/`.

## What Changes

- **Kind tags in every corpus picker.** Each file in the tree carries its kind as a tag in front of its name: in the picker that ticks several pages (lesson log, curriculum, lesson plan) and in the picker that chooses one (a course's info page, the handout of an offline test, a project or a homework). A file without a kind carries no tag. The name keeps its position, and the kind suffix moves into the tag. The search still matches the whole file name, so `pres` still finds `(04) Queries (PRES)`.
- **One colour per kind, the same everywhere.** The module's kind tag (`kindBadge`) takes the colours of the navigation tree's chips: TECH dark green, PRES light green, EXE and ROUT yellow, any other kind red. It keeps its text, so the colour is never the only signal. This applies in the pickers, the curriculum, the lesson plan and the lesson log alike.
- **The tree opens where the teacher was.** A picker opens with the folders down to the folder of the page last chosen in any picker in this browser already open. With nothing remembered, or when that folder no longer exists, it opens `TOPICS/` at the top of the corpus if there is one, and otherwise stays closed as today. A search still opens every folder that leads to a match.
- The file list the pickers load (`/api/corpus-files`, `/api/courses/:id/handout-files`) carries each file's kind, read as `material-names` reads it.

## Capabilities

### New Capabilities

- `corpus-picker`: what every dialog that chooses corpus pages shows and how its tree opens. This covers kind tags, the remembered folder, the `TOPICS/` fallback and search over the whole name.

### Modified Capabilities

(none; the pickers' callers keep their requirements, and `corpus-picker` describes the shared dialog)

## Impact

- `exam/handout.js` (`corpusFiles` adds `materialKind`), `exam/client/handout-picker.js` (both pickers: tag, name without the kind suffix, opening the remembered folder, remembering the choice), `exam/client/curriculum.js` (`kindBadge` with `data-kind`).
- `css/exam.css`: kind colours for `.sl-exam-kind`, light and dark, from the same values as `css/sidebar.css`. The picker's row layout.
- Checks: unit check for `corpusFiles`'s kind; browser checks in the curricula and lesson plans group and the offline test handout group; `test/coverage-map.json` if a guarded file is touched.
- Docs: `docs-exam-module.md` (the picker).
- No migration, no MCP change.
