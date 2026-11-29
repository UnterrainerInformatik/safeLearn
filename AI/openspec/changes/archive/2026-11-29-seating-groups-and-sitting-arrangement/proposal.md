## Why

An offline test with two groups (two handouts, or questions for group B) starts with every participant in group A. Today the teacher clicks A or B row by row. In the room, the rule is almost always the same: the two students on a bench write different groups. The seating plan already knows who sits where, so the module can make that suggestion in one click.

The class's seating plan is not what the room looks like on the day of a test. Some students are absent, and the others move a little: they fill gaps or spread out. The teacher wants to see the sitting on the plan and to change the seats for this one sitting, without touching the class's plan.

Source: Gerald, 2026-11-29, in conversation ("Vorschlag nach Sitzordnung", "Sitzplan-Übersicht", "temporäre Sitzplan-Änderung für Tests", "mit Erklärung").

## What Changes

- **New: a seating arrangement per sitting.** A sitting of a class with a seating plan follows the class's plan until a teacher moves a student for this sitting. From the first such move, the sitting keeps its own copy of the seats. The benches stay those of the class, because they are the room's furniture. Students are dragged, swapped and unseated as in the class's plan. The class's plan is not changed. "Back to the class's plan" drops the copy. The arrangement applies to online and offline sittings, and to make-ups, which each have their own.
- **New: a seating-plan view for offline sittings.** The attendance page gets the same list/plan switch as the live view of an online sitting. Each seat shows the participant's name (and photo with `student-images`), whether they are present or absent, and their group by colour, with the same controls as the row: present/absent and A/B. Absent participants are dimmed. Participants without a seat are listed beside the plan.
- **New: "Suggest groups from the seating plan"** for an offline test with two groups, on the attendance page in both views. For every present participant who has a seat in the sitting's arrangement, the seat on the teacher's left gets group A and the other seat gets group B. The teacher's left is seen from the teacher's wall, facing the class. Because the plan shows that wall at the bottom, it is also the left-hand seat on the plan. Absent participants and those without a seat keep their group. A second click confirms the button, because it overwrites groups. The page then says how many were put in A and in B and how many were left as they were. Every group stays changeable afterwards, row by row or seat by seat. The suggestion is offered whenever groups can be changed: before, during and after the window.
- **New: explanations.** The suggestion button, the "own arrangement for this sitting" marker, "back to the class's plan" and the plan view's seats explain themselves on mouse-over. They use the module's existing `explained` tooltips. A short quiet line above the plan says what moving a student does here.
- **Fixed:** the plan is drawn as the teacher sees the room. The teacher's wall, marked "Teacher", is below the grid. The first row is the bottom row and the last row the top row, and the plan's left is the teacher's left. Plans made so far are mere placeholders and may appear mirrored front to back.
- **Changed:** the live view of an online sitting shows the sitting's arrangement instead of the class's plan, and it can be rearranged there in the same way.

## Capabilities

### New Capabilities

_None._ The sitting's arrangement belongs to `seating-plan`.

### Modified Capabilities

- `seating-plan`: "The plan is a grid of 12 × 9 cells with benches of two seats" draws the teacher's wall below the grid. Also a new requirement for the per-sitting arrangement (copy on first move, benches from the class, reset, independence from the class plan, visibility, closed year), and changes to "The live view can show the sitting on the seating plan" (it shows the sitting's arrangement and can be rearranged there).
- `offline-test`: new requirements for the seating-plan view of the attendance page and for the group suggestion from the seating plan.

## Impact

- `exam/migrations/028-sitting-seating.sql`: new tables `sitting_seating` (a sitting that has its own arrangement) and `sitting_seat` (student → class bench + side, per sitting), with the closed-year triggers.
- `exam/seating.js`: read a sitting's arrangement (its own, or the class's); place, swap and unseat within a sitting, copying the class's seats on the first move; reset; the group suggestion.
- `exam/routes-seating.js` (or `routes-live.js`): `GET/PUT/DELETE /api/sittings/:id/seating…` and `POST /api/sittings/:id/groups/suggest`, behind the sitting's visibility, for teachers only.
- `exam/retention.js`: purge `sitting_seat` by student.
- `exam/client/live.js`: the plan view for offline sittings, seat controls, the suggestion button and its result line; both views load the sitting's arrangement and allow rearranging.
- `exam/client/seating.js`: `SeatingGrid` gets a mode that moves students but not benches. Row `y` is drawn at grid row `height - y`, and the marker "Teacher" goes below the grid.
- `i18n/de.json`, `i18n/en.json` (same keys), `css/exam.css`.
- Tests: `test/exam-seating.test.js`, `test/exam.test.js`.
