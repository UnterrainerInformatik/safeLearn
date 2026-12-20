-- A homework's due date may follow its hand-out day (`homework-handout`,
-- homework-from-lesson-plan design D5).
--
--   assessment.due_follows  1 while a homework's due date (`held_on`) is its
--                           handout's visible-from day + 7 days and follows
--                           it: set by a homework created from a lesson plan,
--                           or created or changed with a visible-from day and
--                           without a date; cleared by a date typed in the
--                           dialog or sent over MCP, and by dragging its due
--                           brick. `exam/homework.js` (`followDue`) moves
--                           `held_on` whenever the visible-from day changes.
--
-- An existing homework follows when its due date is exactly 7 days after the
-- visible-from day of the handout it has; every other column counts as set by
-- hand (0). Other kinds never set the flag. A closed year's homework is set
-- too: its closed-year trigger steps aside for the update and comes back
-- unchanged (031-column-release.sql).

ALTER TABLE assessment ADD COLUMN due_follows INTEGER NOT NULL DEFAULT 0 CHECK (due_follows IN (0, 1));

DROP TRIGGER assessment_closed_year_update;

UPDATE assessment SET due_follows = 1
WHERE kind = 'homework'
  AND id IN (SELECT assessment_id FROM homework_handout WHERE path IS NOT NULL AND date(visible_from, '+7 days') = assessment.held_on);

CREATE TRIGGER assessment_closed_year_update BEFORE UPDATE ON assessment
WHEN EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = OLD.course_id AND y.closed_at IS NOT NULL)
  OR EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = NEW.course_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
