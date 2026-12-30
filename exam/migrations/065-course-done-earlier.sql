-- What a course did of its curriculum before this school year
-- (`course-done-earlier`, design D1, D7).
--
--   course_done_earlier  a page or an online test of the course's curriculum
--                        marked "done earlier", for this course alone: a page
--                        by its path - the same in every item, as ticks are
--                        stored (062) -, an online test by its setup (056).
--                        `by` and `at` say who marked it and when.
--
-- Texts and dividers are not stored: a text counts as done earlier while every
-- page and online test of its block is. The curriculum, its lesson plans and
-- every other course know nothing of it. Fixed in a closed school year, gone
-- with the course, and cleared when the course is given another curriculum.
-- A mark whose page or online test left the curriculum stays and says nothing
-- until it is back, as a tick does. Only adds; every existing row reads as
-- before.
CREATE TABLE course_done_earlier (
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
CREATE TRIGGER course_done_earlier_closed_year_insert BEFORE INSERT ON course_done_earlier
WHEN EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = NEW.course_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER course_done_earlier_closed_year_update BEFORE UPDATE ON course_done_earlier
WHEN EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id IN (OLD.course_id, NEW.course_id) AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER course_done_earlier_closed_year_delete BEFORE DELETE ON course_done_earlier
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = OLD.course_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;

-- Another curriculum, or none: what was done earlier of the old one says nothing of it.
CREATE TRIGGER course_done_earlier_other_curriculum AFTER UPDATE OF curriculum_id ON course
WHEN OLD.curriculum_id IS NOT NEW.curriculum_id
BEGIN DELETE FROM course_done_earlier WHERE course_id = NEW.id; END;
