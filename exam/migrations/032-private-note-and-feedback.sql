-- A semester holds two texts instead of one comment with a visibility flag
-- (`gradebook`, gradebook-student-notes design D2): the private note, which
-- only teachers see, and the feedback, which the student sees. A comment that
-- was marked visible becomes the feedback, every other comment the private
-- note, so no text is lost and none becomes visible that was not before.
--
-- Closed years are moved too. Their update trigger is lifted for the move and
-- recreated unchanged (010-closed-year-guard.sql); the migration runs in one
-- transaction, so it is never missing outside it.
DROP TRIGGER semester_grade_closed_year_update;

ALTER TABLE semester_grade RENAME COLUMN comment TO private_note;
ALTER TABLE semester_grade ADD COLUMN feedback TEXT;

UPDATE semester_grade SET feedback = private_note, private_note = NULL
WHERE comment_visible = 1;

ALTER TABLE semester_grade DROP COLUMN comment_visible;

CREATE TRIGGER semester_grade_closed_year_update BEFORE UPDATE ON semester_grade
WHEN EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = OLD.course_id AND y.closed_at IS NOT NULL)
  OR EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = NEW.course_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
