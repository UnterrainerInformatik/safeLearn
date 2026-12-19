-- foreign_keys: off
-- A lesson of a course is a cell with teachers (`course-timetable`,
-- course-lesson-teachers design D1): one row per course, weekday and period
-- with the lesson's display name, and one row per teacher of it.
--
--   course_lesson          course_id, weekday, period as in 043; `label` now
--                          belongs to the lesson, the same for all teachers
--   course_lesson_teacher  the lowercased directory usernames of the lesson's
--                          teachers, one or more; who entered a lesson is not
--                          recorded. A lesson without teacher rows is kept out
--                          by the write path, not by the schema.
--
-- 043 stored one row per teacher with a name each. Those rows are merged per
-- cell: one lesson, all its teachers, and as its name the one name they had,
-- or their distinct names in order of username joined by ' / ' while that
-- fits 40 characters, else the first (design D2).
--
-- Both tables get the closed-year triggers of 043, created after the copy:
-- created before, the insert trigger would refuse a closed year's rows.

CREATE TABLE new_course_lesson (
  course_id INTEGER NOT NULL REFERENCES course (id) ON DELETE CASCADE,
  weekday INTEGER NOT NULL CHECK (weekday BETWEEN 1 AND 5),
  period INTEGER NOT NULL CHECK (period >= 0),
  label TEXT CHECK (label IS NULL OR length(label) BETWEEN 1 AND 40),
  PRIMARY KEY (course_id, weekday, period)
);

-- The distinct names of each cell in order of username (the first teacher
-- who used it), joined; the order of the ordered subquery carries into
-- group_concat.
INSERT INTO new_course_lesson (course_id, weekday, period, label)
  SELECT cell.course_id, cell.weekday, cell.period,
    CASE
      WHEN names.joined IS NULL THEN NULL
      WHEN length(names.joined) <= 40 THEN names.joined
      ELSE names.first
    END
  FROM (SELECT DISTINCT course_id, weekday, period FROM course_lesson) AS cell
  LEFT JOIN (
    SELECT course_id, weekday, period, group_concat(label, ' / ') AS joined, min(first) AS first
    FROM (
      SELECT l.course_id, l.weekday, l.period, l.label,
        (SELECT f.label FROM course_lesson f
          WHERE f.course_id = l.course_id AND f.weekday = l.weekday AND f.period = l.period AND f.label IS NOT NULL
          ORDER BY f.username LIMIT 1) AS first
      FROM course_lesson l
      WHERE l.label IS NOT NULL
        AND l.username = (SELECT min(u.username) FROM course_lesson u
          WHERE u.course_id = l.course_id AND u.weekday = l.weekday AND u.period = l.period AND u.label = l.label)
      ORDER BY l.course_id, l.weekday, l.period, l.username
    )
    GROUP BY course_id, weekday, period
  ) AS names ON names.course_id = cell.course_id AND names.weekday = cell.weekday AND names.period = cell.period;

CREATE TABLE course_lesson_teacher (
  course_id INTEGER NOT NULL,
  weekday INTEGER NOT NULL,
  period INTEGER NOT NULL,
  username TEXT NOT NULL CHECK (length(username) BETWEEN 1 AND 256),
  PRIMARY KEY (course_id, weekday, period, username),
  FOREIGN KEY (course_id, weekday, period) REFERENCES new_course_lesson (course_id, weekday, period) ON DELETE CASCADE
);
INSERT INTO course_lesson_teacher (course_id, weekday, period, username)
  SELECT course_id, weekday, period, username FROM course_lesson;

DROP TABLE course_lesson;
ALTER TABLE new_course_lesson RENAME TO course_lesson;

-- Removing a teacher from a class and their next lessons look up by username.
CREATE INDEX course_lesson_teacher_username ON course_lesson_teacher (username);

-- The year: through `course_id` (course, class), as in 043.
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

CREATE TRIGGER course_lesson_teacher_closed_year_insert BEFORE INSERT ON course_lesson_teacher
WHEN EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = NEW.course_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER course_lesson_teacher_closed_year_update BEFORE UPDATE ON course_lesson_teacher
WHEN EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id IN (OLD.course_id, NEW.course_id) AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER course_lesson_teacher_closed_year_delete BEFORE DELETE ON course_lesson_teacher
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = OLD.course_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
