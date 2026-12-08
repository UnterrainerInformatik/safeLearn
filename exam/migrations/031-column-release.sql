-- The release moves from the offline test to the column (`gradebook-sheet`,
-- column-grade-release design D1): every column of kind test, short test or
-- homework is released or not, whether typed by hand or an offline test's.
-- `released_at` is the time of the release, NULL while the column is not
-- released. Other kinds keep NULL, and nothing reads it for them.
--
-- Every such column that exists now counts as released, so no result a
-- student already sees disappears; an offline test's column then takes its
-- test's state, which can be NULL. Every column created afterwards starts
-- with NULL. `test.released_at` stays and is written in step by the code, so
-- a rollback still reads the right state of an offline test.
ALTER TABLE assessment ADD COLUMN released_at TEXT;

-- A closed year's columns count as released too. Its closed-year trigger
-- would refuse the update, so it steps aside for it and comes back unchanged
-- (014-presentations-projects.sql).
DROP TRIGGER assessment_closed_year_update;

UPDATE assessment SET released_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE kind IN ('test', 'shorttest', 'homework');

UPDATE assessment SET released_at = (SELECT t.released_at FROM test t WHERE t.assessment_id = assessment.id)
WHERE id IN (SELECT assessment_id FROM test WHERE kind = 'offline' AND assessment_id IS NOT NULL);

CREATE TRIGGER assessment_closed_year_update BEFORE UPDATE ON assessment
WHEN EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = OLD.course_id AND y.closed_at IS NOT NULL)
  OR EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = NEW.course_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
