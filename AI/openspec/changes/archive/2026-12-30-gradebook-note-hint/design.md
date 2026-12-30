## Context

See proposal.md for the motivation. Today `notePopover` in `exam/client/gradebook.js` builds one `button.sl-exam-note-mark` per editable cell and sets `hidden` on it while the cell holds no note. The mark is a 24 × 24 px button in the cell's top right corner that draws a filled triangle with `::after`; a cell with a visible mark gets `padding-right: 26px` through a `:has()` rule, so the mark covers nothing of the result. The line above the sheet is `div.sl-exam-gradebook-actions` with the semester picker, `saveStatus()`, the release notice and the link buttons. Result fields and note fields carry `data-row` / `data-col`, note fields `data-part="note"`.

Constraints from DESIGN.md: colours only through `--sl-exam-*` tokens, a second sign beside colour, two small text sizes, no decoration, a grid that does not weight every cell the same.

## Goals / Non-Goals

**Goals:**
- A teacher who has never added a note finds the way with the pointer and with the keyboard.
- The sheet looks as it does today while nothing is hovered or focused.
- No reflow: nothing moves when the sign appears.

**Non-Goals:**
- Changing which key opens the note.
- A sign on every empty cell at once.
- Touch-first behaviour beyond what the focus already gives (the planning and grading pages are desk and laptop pages, see PRODUCT.md).

## Decisions

**D1. The mark has three states instead of two: none, outlined, filled.** The button stays in every editable cell, as today. Instead of `hidden`, an empty cell's mark gets a state attribute (`data-empty`), and CSS shows it only under `td:hover` and `td:focus-within`. The `[hidden]` rule goes; the read-only `span` mark is untouched.
*Alternative:* a second element for the outline. Rejected: two elements for one control, and the click handler already does what is needed.

**D2. Outline by shape, same colour.** The outlined triangle is the filled one with a hole: the same `::after` box with `--sl-exam-note-dot`, cut by a `clip-path` polygon that leaves a frame about 1.5 px wide, at a slightly larger size (0.8em) so the frame reads at the sheet's font size. No new colour, no dark value needed.
*Alternative:* a `+` glyph or a pencil icon. Rejected: a new sign beside the corner would be a second vocabulary for the same thing, and an icon in a cell weights every hovered cell.

**D3. The outlined mark's target is 16 × 16 px and takes no room.** The `:has()` padding rule is narrowed to marks that are not empty, so an empty cell never changes its padding, hovered or not. The outlined button is 16 × 16 px in the corner; the filled one stays 24 × 24 px. On a cell whose result reaches the right edge, the top right 16 px of the field belong to the mark; the field stays reachable everywhere else and by every key.
*Alternative:* 24 × 24 px with reserved padding on every editable cell. Rejected: it widens every column of the sheet by 26 px, which the dense sheet was built to avoid. *Alternative:* 24 × 24 px without padding. Rejected: it takes a third of a narrow field from the pointer.

**D4. The hint is one element on the line, driven by `focusin`/`focusout` on the sheet's root.** One listener on the gradebook element reads the focused element: a result field of an editable cell, a note field (`data-part="note"`), or neither, and sets the hint's text. `focusout` clears it only when the focus leaves both kinds (checked on the next `focusin` or with `relatedTarget`), so moving between cells does not flicker. The element is always in the line, with `min-width` of its longer text measured in `ch` and `visibility` toggled by being empty, so the line's items do not move; it stands directly after the save status.
*Alternative:* a hint inside each popover. Rejected for the result-field hint, which has no popover to stand in, and two places for the keys would be harder to learn than one.

**D5. Not a live region.** The hint has no `aria-live`: it would speak on every arrow key. The same keys stand in the explanation behind the help control (`hintNotes`), and the outlined mark's accessible name tells the action. The hint's arrows and "Esc" are plain text, not `kbd` boxes, at the 0.9em secondary size in the quiet colour.

**D6. Texts.** New keys under `exam.gradebook`: `noteAdd` ("Notiz hinzufügen (→)" / "Add note (→)") for the tooltip, `noteAddFor` ("Notiz für {person} in {column} hinzufügen") for the accessible name, `keysResult` ("→ Notiz"), `keysNote` ("Esc zurück · ↑ ↓ nächster Schüler"). The filled mark keeps `noteMark`. `hintNotes` says that the corner shows while the cell is pointed at or focused. Both catalogs get the same keys (BabelEdit format).

## Risks / Trade-offs

- [The line above the sheet scrolls out of view on a long class, and the hint with it] → The outlined corner appears on the focused cell itself, so the keyboard user still gets a sign at the cell; the line's hint adds the key's name while it is in view. Making the line sticky is a different change.
- [16 px is below the 24 px target the filled mark offers] → The same action is reachable by the right arrow and, on an online test's column, by clicking the cell; the filled mark, which is the only way to read a note with the pointer, keeps 24 px.
- [Hover in a dense sheet could look like flicker when the pointer crosses many cells] → The outline is small and has no transition; if it reads as noise in the browser check, delay it by about 150 ms with a `transition-delay` on opacity.
- [Firefox renders `clip-path` frames and `:has()` differently] → Measure the mark and the cell's width headless in Firefox as well as in Chromium (task 4).

## Open Questions

None.
