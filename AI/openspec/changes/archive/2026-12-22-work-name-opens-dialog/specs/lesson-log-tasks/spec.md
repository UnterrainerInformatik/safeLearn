## MODIFIED Requirements

### Requirement: A task brick shows the task and its real deadline

A hand-out brick SHALL show the kind of task in words (homework or project), the task's name and its due date; a due brick SHALL say in words that the task is due, with its name and its due date. The dates SHALL be written in the reader's locale (`locale-formats`). The due date shown SHALL always be the task's current due date, wherever the brick stands.

On the teacher's page a task brick's name SHALL link to the homework's column in the gradebook or to the project's page. While the task can be configured in the lesson log (`planned-assessments`), a plain click on the name SHALL open its dialog instead of following the link. On the students' page a homework's hand-out brick SHALL link to its handout while it is served to the student (`homework-handout`), a project's hand-out brick to the student's group's handout while the project runs (`project-handout`), and otherwise neither SHALL be a link; a due brick SHALL NOT be a link.

#### Scenario: What a student reads

- **WHEN** a student opens the lesson log on Monday 2026-10-05, the handout of `CDI 1` is visible from that day and `CDI 1` is due on 2026-11-09
- **THEN** the first lesson of that day shows a brick that reads homework, `CDI 1` and due 09.11.2026, with `CDI 1` as a link to the handout

#### Scenario: The due brick

- **WHEN** the student opens the week of 2026-11-09
- **THEN** the last lesson of Monday reads that `CDI 1` is due on 09.11.2026, without a link

#### Scenario: A project the student is not running yet

- **WHEN** the project `Web Shop` has a planned start and has not started
- **THEN** its hand-out brick on the students' page names `Web Shop` without a link

#### Scenario: A teacher clicks the due brick's name

- **WHEN** today is 2026-10-12, `CDI 1` was handed out on 2026-10-05 and is due on 2026-11-09, and a teacher clicks `CDI 1` on its due brick
- **THEN** the dialog of `CDI 1` opens and the lesson log stays open
