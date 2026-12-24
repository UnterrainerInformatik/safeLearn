## Context

See proposal.md for the motivation. The row is rendered by `getSideBar` in `obsidian.js` as `.sl-guide-head`: subject, class and, with several courses, `.sl-guide-choice` with an invisible native `select` over the word "Course" that calls `chooseGuideCourse(id)` (`obsidian-page.js`). That function stores `gc`, asks `exam/client/guide.js` to redraw and marks the course in the top bar's lesson log menu. `guide.js` sets the `select` back when the request fails.

The top bar's lesson log menu (`#slLogButton`, `#slLogCourses`) is a button with a list of the same courses, opened and closed by the page script. It is a menu of links; this one is a choice with a value.

`reader-course-colours` gives each course a `family` and the variables `--sl-course-<family>`.

## Goals / Non-Goals

**Goals:**

- One target, the row, with the behaviour and the names assistive technology knows from a native list.
- The list is there at first paint, rendered by the server; the page script only opens, closes and moves in it.
- `chooseGuideCourse` stays the single way a course changes.

**Non-Goals:**

- Changing which courses a reader has, their order, or what is remembered.
- The top bar's lesson log menu, which leads to pages and keeps its look.
- A search field in the list, or groups by class or year.

## Decisions

**D1 - A button with a listbox.** With several courses `.sl-guide-head` is a `<button aria-haspopup="listbox" aria-expanded aria-controls>` whose name reads "Course: WMC 4AHIF"; the list is `<ul role="listbox">` of `<li role="option" aria-selected data-course data-sl-course="<family>">`, rendered hidden by the server. With one course the row stays the `div` it is. Alternative: `role="menu"` as in the top bar. Rejected: a menu holds actions, and a screen reader would not say which course is chosen. Alternative: keep the `select` and style it. Rejected: an open native list cannot be styled in Firefox, which Gerald uses.

**D2 - Focus moves into the list.** Opening puts the focus on the chosen option, the arrows move it (`tabindex` roving), so no `aria-activedescendant` is needed and the visible focus ring is the browser's. Tab closes the list and goes on from the row. Typing a letter goes to the next option whose subject starts with it.

**D3 - The list lies over what is below the row.** It is positioned under the row inside the sidebar, as wide as the row, with a shadow and `max-height` to the sidebar's end and its own scrolling; the tree and the view do not move. In the drawer it is the same element.

**D4 - The entries carry their family, the mark is an icon.** An option stands on `--sl-course` of its own `data-sl-course` with the family's text colour. The chosen one shows the `Check` icon at its start; the others keep the icon's place empty so the names align. The row shows `ChevronDown`, turned while the list is open.

**D5 - The page script owns the behaviour.** The handlers stand beside those of the lesson log menu in `obsidian-page.js`; `guide.js` only writes subject, class, the chosen option and the family when a course is shown, and after a failed request the row simply still shows the course that is in effect.

**D6 - Wording.** `app.guide.course` stays as the label ("Course" / "Kurs") in the row's name; the list is named "Courses" / "Kurse". The visible word "Course" at the right goes.

## Assumptions

Proposed by Claude on 2026-12-24, confirmed by Gerald with the shots on 2026-12-24:

- The class stands beside the subject in every entry.
- The course in effect carries a check mark.
- Arrow keys and Enter as in a native list; Escape or a click beside it closes.
- With one course the row is a label only.

Decided in this design, beyond the source entry:

- The list opens with the focus on the chosen course, and Home, End and a typed letter work.
- The row shows a chevron as the sign that it opens.
- The entries keep the order the courses have today (next lesson first).

## Risks / Trade-offs

- [A hand-made list misses what a native one gives on a phone (the system's picker)] → entries of at least 40 px in the drawer; checked at 390 px.
- [Two classes of one subject look alike] → the class is always written, and the check mark says which is in effect.
- [The whole row as a button changes its text style] → the button is reset to the row's look; the shots compare before and after.
- [Checks choose a course through the `select`] → one helper in the harness opens the list and clicks the entry; task 3.1.

## Migration Plan

None; `gc` keeps its key and values. Rollback is a revert.
