## ADDED Requirements

### Requirement: Task bricks and a test's brick have looks of their own

A hand-out brick and a due brick of a homework or a project (`lesson-log-tasks`) SHALL be bricks like the others, in a colour that no kind and no test's sitting uses, the same for homework and projects, with values of its own in light and dark mode and the contrast of every brick. The two SHALL be told apart in words (handed out, due) and not by colour alone; the due brick MAY carry a mark of its own beside the words.

A brick that cannot be picked up (a test's sitting that may not be moved, any brick on the students' page) SHALL NOT show that it can be moved. A test's sitting brick that may be moved SHALL be picked up as every other brick (press anywhere, lifted, slot, Escape), its link keeping working on a click without a drag; dropping it SHALL ask for confirmation in the page before anything changes.

#### Scenario: Three looks in one lesson

- **WHEN** a lesson holds a PRES page, the hand-out brick of `CDI 1` and the sitting of `Quarkus REST Basics`
- **THEN** the three bricks have three different colours, and the hand-out brick reads handed out in words

#### Scenario: A sitting that is over

- **WHEN** the pointer rests on the brick of a sitting whose start window has closed
- **THEN** the brick does not show that it can be moved, and pressing it starts no drag
