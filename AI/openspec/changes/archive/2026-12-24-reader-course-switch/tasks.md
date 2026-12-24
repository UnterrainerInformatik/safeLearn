## 1. The row and its list

- [x] 1.1 `getSideBar`: with several courses render the row as a button with `aria-haspopup="listbox"` and the hidden listbox of the courses, each with subject, class, `data-course` and its family; with one course the row as today without `.sl-guide-choice` (design D1, D4)
- [x] 1.2 i18n in `en.json` and `de.json`: the row's name with the course in effect, the list's name; remove what only the visible word "Course" used (design D6)
- [x] 1.3 `css/guide.css`: the row as a button with its chevron, the list over the tree and the view with its own scrolling, an entry on its family's colour with the check mark, at least 40 px high at 1024 px and below; delete the rules of `.sl-guide-choice` (design D3, D4)

## 2. Behaviour

- [x] 2.1 `obsidian-page.js`: open on click, Enter, Space and the arrow keys with the focus on the chosen entry; close on Escape, a click outside and when the focus leaves; `aria-expanded` kept right (design D2, D5)
- [x] 2.2 Arrow keys, Home, End and a typed letter move the focus; Enter, Space and a click choose through `chooseGuideCourse`, close the list and put the focus on the row
- [x] 2.3 `exam/client/guide.js`: on a change write subject, class, the chosen entry (`aria-selected`, the check mark) and the row's family; drop the code that sets the `select`
- [x] 2.4 The offer "Change to …" in the line above the tree and the top bar's lesson log menu keep the row and the list in step

## 3. Checks with the module on

- [x] 3.1 A helper of the harness that chooses a course through the list; use it wherever a check sets the `select` today (`test/exam.test.js`, `test/checks/views.js`)
- [x] 3.2 Two courses: the click on the row opens the list, the entry changes tabs, view, the line on the page and the pager without a reload, and the choice holds on the next page
- [x] 3.3 Keyboard: down, down, Enter chooses the second course with the focus back on the row; Escape and a click into the tree close without a change; Home, End and a letter
- [x] 3.4 One course: no button, no list, nothing in the Tab order; a reader without a course has no row
- [x] 3.5 Names and states for assistive technology: the row's name, `aria-expanded`, `role="option"` with `aria-selected` on exactly one entry
- [x] 3.6 Each entry has its family's colour with a text contrast of at least 4.5:1, light and dark; two classes of one subject both name their class
- [x] 3.7 At 390 px in the drawer the entries are at least 40 px high and a long list scrolls inside the sidebar

## 4. Verification and records

- [x] 4.1 Shots of the closed row, the open list with three courses and the drawer at 390 px, light and dark, in Chromium and Firefox; show them to Gerald with the points under "Assumptions"
- [x] 4.2 Run the unit group and the affected browser groups; ask Gerald before a full `npm test` and note the change in `AI/memory/test-full-run-state.md`
- [x] 4.3 Update `DESIGN.md`, `docs-exam-module.md` and `AI/architecture.md`
