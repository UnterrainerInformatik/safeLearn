-- The lessons of a course (`course-timetable`, course-timetable design D1):
-- one row per course, teacher, weekday and period, repeated every week of the
-- course's school year.
--
--   course_id  the course; its lessons go with it
--   username   the lowercased directory username of the teacher who teaches
--              the lesson and entered it
--   weekday    ISO, Monday 1 to Friday 5
--   period     the number of one of the school's periods (SCHOOL_PERIODS), not
--              its clock times: a number the deployment no longer configures
--              is left out on read and its row stays
--   label      the lesson's display name ("POSE"), NULL while it is called by
--              the course's subject
--
-- The lessons are part of the year's record of their course, so the table
-- gets the closed-year triggers of 010-year-change.sql. Only adds; nothing is
-- rebuilt, and every course starts without lessons.

CREATE TABLE course_lesson (
  course_id INTEGER NOT NULL REFERENCES course (id) ON DELETE CASCADE,
  username TEXT NOT NULL CHECK (length(username) BETWEEN 1 AND 256),
  weekday INTEGER NOT NULL CHECK (weekday BETWEEN 1 AND 5),
  period INTEGER NOT NULL CHECK (period >= 0),
  label TEXT CHECK (label IS NULL OR length(label) BETWEEN 1 AND 40),
  PRIMARY KEY (course_id, username, weekday, period)
);
-- Removing a teacher from a class removes by username.
CREATE INDEX course_lesson_username ON course_lesson (username);

-- The year: through `course_id` (course, class).
CREATE TRIGGER course_lesson_closed_year_insert BEFORE INSERT ON course_lesson
WHEN EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = NEW.course_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER course_lesson_closed_year_update BEFORE UPDATE ON course_lesson
WHEN EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id IN (OLD.course_id, NEW.course_id) AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER course_lesson_closed_year_delete BEFORE DELETE ON course_lesson
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = OLD.course_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
