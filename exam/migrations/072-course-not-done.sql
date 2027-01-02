-- What a course does not do of its curriculum, on purpose
-- (`course-not-done`, design 1).
--
--   course_not_done  a page or an online test of the course's curriculum
--                    marked "not done, on purpose", for this course alone:
--                    a page by its path, an online test by its setup, as
--                    `course_done_earlier` stores them (065). `by` and `at`
--                    say who marked it and when.
--
-- A table of its own and no kind on `course_done_earlier`: what is done
-- earlier counts as held and as covered, what is not done counts as neither,
-- and a reader of 065 that knows nothing of this table counts nothing for it.
-- A page carries one of the two marks; the server's write takes the other
-- away (no trigger: Undo puts both tables back row by row). Fixed in a closed
-- school year, gone with the course, and cleared when the course is given
-- another curriculum. A mark whose page or online test left the curriculum
-- stays and says nothing until it is back. Only adds; it writes no row, and
-- every existing row reads as before.
CREATE TABLE course_not_done (
  id INTEGER PRIMARY KEY,
  course_id INTEGER NOT NULL REFERENCES course (id) ON DELETE CASCADE,
  path TEXT CHECK (path IS NULL OR path <> ''),
  setup_id INTEGER,
  by TEXT,
  at TEXT NOT NULL,
  CHECK ((path IS NULL) <> (setup_id IS NULL)),
  UNIQUE (course_id, path),
  UNIQUE (course_id, setup_id)
);

-- The year: through `course_id` (course, class), as in 056.
CREATE TRIGGER course_not_done_closed_year_insert BEFORE INSERT ON course_not_done
WHEN EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = NEW.course_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER course_not_done_closed_year_update BEFORE UPDATE ON course_not_done
WHEN EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id IN (OLD.course_id, NEW.course_id) AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER course_not_done_closed_year_delete BEFORE DELETE ON course_not_done
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = OLD.course_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;

-- Another curriculum, or none: what was not done of the old one says nothing of it.
CREATE TRIGGER course_not_done_other_curriculum AFTER UPDATE OF curriculum_id ON course
WHEN OLD.curriculum_id IS NOT NEW.curriculum_id
BEGIN DELETE FROM course_not_done WHERE course_id = NEW.id; END;
