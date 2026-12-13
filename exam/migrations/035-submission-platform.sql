-- The submission platform (`submission-platform`, design D5): a course's
-- binding to a classroom of the instance's platform, and the assignment the
-- server created there for a column.
--
--   course_platform        one row per bound course. `binding` is the
--                          platform's own JSON (Classroom 50: org and
--                          classroom), so a later platform needs no migration.
--   submission_assignment  one row per column with an assignment. `binding`
--                          is copied from the course at creation: the course
--                          may be bound elsewhere later, the assignment stays
--                          where it was made. `slug` is set the moment the
--                          platform accepts it and never changes.
--
-- Neither table is copied by the year change, `copyCourse` or the next-class
-- builder, so a new course starts unbound. Both get the closed-year triggers
-- 010-year-change.sql asks of a table with a path to `school_year`. Only adds
-- tables, so every existing course reads as unbound and every existing column
-- as without an assignment.

CREATE TABLE course_platform (
  course_id INTEGER PRIMARY KEY REFERENCES course (id) ON DELETE CASCADE,
  platform TEXT NOT NULL CHECK (platform <> ''),
  binding TEXT NOT NULL CHECK (json_valid(binding)),
  updated_at TEXT NOT NULL
);

CREATE TABLE submission_assignment (
  assessment_id INTEGER PRIMARY KEY REFERENCES assessment (id) ON DELETE CASCADE,
  platform TEXT NOT NULL CHECK (platform <> ''),
  binding TEXT NOT NULL CHECK (json_valid(binding)),
  slug TEXT,
  template TEXT,
  state TEXT NOT NULL CHECK (state IN ('pending', 'created', 'stale', 'failed')),
  error TEXT,
  accept_link TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (state NOT IN ('created', 'stale') OR (slug IS NOT NULL AND accept_link IS NOT NULL))
);

-- A column renamed or redated marks its created assignment out of date, whatever
-- path wrote it (the sheet, an offline test's name, a sitting moving the test's
-- date); the server then updates the platform and marks it created again
-- (design D6). A failed update's reason is cleared, so the new change is tried.
CREATE TRIGGER submission_assignment_follow AFTER UPDATE OF name, held_on ON assessment
WHEN OLD.name IS NOT NEW.name OR OLD.held_on IS NOT NEW.held_on
BEGIN
  UPDATE submission_assignment SET state = 'stale', error = NULL, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE assessment_id = NEW.id AND state IN ('created', 'stale');
END;

-- course_platform: its year through course_id (course)
CREATE TRIGGER course_platform_closed_year_insert BEFORE INSERT ON course_platform
WHEN EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = NEW.course_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER course_platform_closed_year_update BEFORE UPDATE ON course_platform
WHEN EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = OLD.course_id AND y.closed_at IS NOT NULL)
  OR EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = NEW.course_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER course_platform_closed_year_delete BEFORE DELETE ON course_platform
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = OLD.course_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;

-- submission_assignment: its year through assessment_id (assessment)
CREATE TRIGGER submission_assignment_closed_year_insert BEFORE INSERT ON submission_assignment
WHEN EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = NEW.assessment_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER submission_assignment_closed_year_update BEFORE UPDATE ON submission_assignment
WHEN EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = OLD.assessment_id AND y.closed_at IS NOT NULL)
  OR EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = NEW.assessment_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER submission_assignment_closed_year_delete BEFORE DELETE ON submission_assignment
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = OLD.assessment_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
