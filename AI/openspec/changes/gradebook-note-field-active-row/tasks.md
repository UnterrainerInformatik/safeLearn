## 1. Sheet

- [ ] 1.1 `css/exam.css`: open note field `width: 40ch`. Add an expanded rule for `.sl-exam-sheet tr.is-marked .is-note-open .sl-exam-note` with the same sizing as the `:focus` rule (D1, D2).
- [ ] 1.2 `exam/client/gradebook.js`: `fitMarkedNotes(table)` as the `field-sizing` fallback. Call it from `openNotes` and when the marked row changes; `growNote` keeps its focus and input handling (D3).
- [ ] 1.3 Update the comments at the CSS rules and at `openNotes`/`growNote` to the new behaviour.

## 2. Checks and docs

- [ ] 2.1 Browser check in the gradebook sheet tests: points field focused in a row with a multi-line note → that note field is about 40ch wide and taller than one line, the other rows' fields are one line. After the down arrow, the expansion moves to the next row. Add the check to `test/coverage-map.json`.
- [ ] 2.2 `docs-exam-module.md`: adjust the width wherever the note field is described.
- [ ] 2.3 Run the targeted checks, then the full `npm test` once.
