## ADDED Requirements

### Requirement: A task brick says when it was handed out and from which handout

A due brick SHALL say in words, beside its due date, the day its task was handed out, in the reader's locale (`locale-formats`), when the task has a hand-out day (`lesson-log-tasks`); it SHALL be the task's current hand-out day wherever the hand-out brick stands. A task without a hand-out day SHALL show no such words.

When the title of a task's handout (`gradebook-sheet`) differs from the task's name, its hand-out brick and its due brick SHALL show that title below the name, in smaller text. On the students' page the title SHALL be shown only while the hand-out brick links to the handout (`homework-handout`, `project-handout`). The same words SHALL stand in the lines of a task in the course's next lesson on the course page and on the start page (`lesson-plan`).

#### Scenario: The due brick of a homework

- **WHEN** the homework `CDI 1` has a handout visible from 2026-10-05 and is due on 2026-11-09
- **THEN** its due brick reads due 09.11.2026 and handed out 05.10.2026

#### Scenario: A name that differs from the handout

- **WHEN** the homework is named `HÜ 3` and its handout is `(01) CDI 1 (EXE).md`
- **THEN** both its bricks read `HÜ 3` with `CDI 1` below it in smaller text

#### Scenario: A name that follows the handout

- **WHEN** the homework is named `CDI 1` by its handout
- **THEN** its bricks show the name only

#### Scenario: Before the student may read the handout

- **WHEN** a student looks at the hand-out brick of `HÜ 3` before its handout is visible
- **THEN** the brick reads `HÜ 3` without the handout's title

### Requirement: A task's two bricks are highlighted together

Pointing at a task's hand-out brick or due brick, or moving the keyboard focus onto it, SHALL highlight the other brick of the same task wherever the page shows it, in a lesson or in a week's Info, on the teacher's and on the students' page, and SHALL take the highlight away when the pointer or focus leaves. The highlight SHALL be visible in light and dark mode and SHALL NOT rely on colour alone. A drag SHALL NOT be changed by it. When the other brick is not shown on the page, nothing SHALL be highlighted.

#### Scenario: Finding the hand-out of a due brick

- **WHEN** the teacher points at the due brick of `CDI 1` in the week of 2026-11-09 and its hand-out brick stands in the week of 2026-10-05, which the page shows too
- **THEN** the hand-out brick of `CDI 1` is highlighted until the pointer leaves the due brick

#### Scenario: Two homework at once

- **WHEN** the weeks shown hold the bricks of `CDI 1` and of `CDI 2`, and the teacher focuses the hand-out brick of `CDI 2` with the keyboard
- **THEN** only the due brick of `CDI 2` is highlighted
