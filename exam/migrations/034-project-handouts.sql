-- A gradebook project's handouts (`project-handout`, project-handouts design
-- D1, D2): the project stays a row of `assessment` with `kind = 'project'`,
-- and these tables hang off it.
--
--   project_run       one row per project once a planned start or a start is
--                     set. Not started: `started_at` NULL; running:
--                     `started_at` set and `ended_at` NULL; ended: `ended_at`
--                     set. A restart clears `ended_at` and sets `started_at`
--                     anew; `first_started_at` keeps the first start, the day
--                     `DATE` stands for.
--   project_handout   the project's handouts, 1 to 10, each a corpus path at a
--                     position; the position is the group's number.
--   project_group     a student's group, as the handout row it points at, so
--                     reordering moves each group with its file. No row, or
--                     a NULL handout (its handout was removed), is group 1.
--                     A leaver's row is kept, so a return restores it.
--   project_variable  the values of the handouts' variables, one list per
--                     project, as `test_variable` is per test. `CLASS`,
--                     `DATE` and `DUE_DATE` are computed and never stored.
--
-- Rows are taken only for a project (`kind = 'project'`), and every table
-- gets the closed-year triggers 010-year-change.sql asks of a table with a
-- path to `school_year`, through `assessment.course_id`. Only adds tables, so
-- every existing project reads as not started, without handouts.

CREATE TABLE project_run (
  assessment_id INTEGER PRIMARY KEY REFERENCES assessment (id) ON DELETE CASCADE,
  planned_start TEXT,           -- ISO date, only feeds DATE before the first start
  started_at TEXT,              -- ISO timestamp of the latest start
  first_started_at TEXT,        -- ISO timestamp of the first start, never cleared
  ended_at TEXT,                -- ISO timestamp of the end, cleared by a restart
  CHECK (ended_at IS NULL OR started_at IS NOT NULL),
  CHECK ((started_at IS NULL) = (first_started_at IS NULL))
);
-- The attachment gate asks for the running projects at every request of a student.
CREATE INDEX project_run_state ON project_run (started_at, ended_at);

CREATE TABLE project_handout (
  id INTEGER PRIMARY KEY,
  assessment_id INTEGER NOT NULL REFERENCES assessment (id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position BETWEEN 1 AND 10),
  path TEXT NOT NULL CHECK (path <> ''),
  UNIQUE (assessment_id, position)
);

CREATE TABLE project_group (
  assessment_id INTEGER NOT NULL REFERENCES assessment (id) ON DELETE CASCADE,
  username TEXT NOT NULL REFERENCES student (username),
  handout_id INTEGER REFERENCES project_handout (id) ON DELETE SET NULL,
  PRIMARY KEY (assessment_id, username)
);
-- The attachment gate and the retention purge look a student's groups up.
CREATE INDEX project_group_username ON project_group (username);
CREATE INDEX project_group_handout ON project_group (handout_id);

CREATE TABLE project_variable (
  assessment_id INTEGER NOT NULL REFERENCES assessment (id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (name GLOB '[A-Z]*' AND name NOT GLOB '*[^A-Z0-9_]*'),
  value TEXT NOT NULL CHECK (value <> ''),
  PRIMARY KEY (assessment_id, name)
);

-- Only a project takes them: a column of another kind is refused on insert.
CREATE TRIGGER project_run_project_only BEFORE INSERT ON project_run
WHEN NOT EXISTS (SELECT 1 FROM assessment WHERE id = NEW.assessment_id AND kind = 'project')
BEGIN SELECT RAISE(ABORT, 'exam: not a project'); END;
CREATE TRIGGER project_handout_project_only BEFORE INSERT ON project_handout
WHEN NOT EXISTS (SELECT 1 FROM assessment WHERE id = NEW.assessment_id AND kind = 'project')
BEGIN SELECT RAISE(ABORT, 'exam: not a project'); END;
CREATE TRIGGER project_group_project_only BEFORE INSERT ON project_group
WHEN NOT EXISTS (SELECT 1 FROM assessment WHERE id = NEW.assessment_id AND kind = 'project')
BEGIN SELECT RAISE(ABORT, 'exam: not a project'); END;
CREATE TRIGGER project_variable_project_only BEFORE INSERT ON project_variable
WHEN NOT EXISTS (SELECT 1 FROM assessment WHERE id = NEW.assessment_id AND kind = 'project')
BEGIN SELECT RAISE(ABORT, 'exam: not a project'); END;
-- A group points at a handout of its own project.
CREATE TRIGGER project_group_own_handout_insert BEFORE INSERT ON project_group
WHEN NEW.handout_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM project_handout WHERE id = NEW.handout_id AND assessment_id = NEW.assessment_id)
BEGIN SELECT RAISE(ABORT, 'exam: handout of another project'); END;
CREATE TRIGGER project_group_own_handout_update BEFORE UPDATE OF handout_id ON project_group
WHEN NEW.handout_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM project_handout WHERE id = NEW.handout_id AND assessment_id = NEW.assessment_id)
BEGIN SELECT RAISE(ABORT, 'exam: handout of another project'); END;

-- project_run: its year through assessment_id (assessment)
CREATE TRIGGER project_run_closed_year_insert BEFORE INSERT ON project_run
WHEN EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = NEW.assessment_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER project_run_closed_year_update BEFORE UPDATE ON project_run
WHEN EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = OLD.assessment_id AND y.closed_at IS NOT NULL)
  OR EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = NEW.assessment_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER project_run_closed_year_delete BEFORE DELETE ON project_run
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = OLD.assessment_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;

-- project_handout: its year through assessment_id (assessment)
CREATE TRIGGER project_handout_closed_year_insert BEFORE INSERT ON project_handout
WHEN EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = NEW.assessment_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER project_handout_closed_year_update BEFORE UPDATE ON project_handout
WHEN EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = OLD.assessment_id AND y.closed_at IS NOT NULL)
  OR EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = NEW.assessment_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER project_handout_closed_year_delete BEFORE DELETE ON project_handout
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = OLD.assessment_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;

-- project_group: its year through assessment_id (assessment)
CREATE TRIGGER project_group_closed_year_insert BEFORE INSERT ON project_group
WHEN EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = NEW.assessment_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER project_group_closed_year_update BEFORE UPDATE ON project_group
WHEN EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = OLD.assessment_id AND y.closed_at IS NOT NULL)
  OR EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = NEW.assessment_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER project_group_closed_year_delete BEFORE DELETE ON project_group
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = OLD.assessment_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;

-- project_variable: its year through assessment_id (assessment)
CREATE TRIGGER project_variable_closed_year_insert BEFORE INSERT ON project_variable
WHEN EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = NEW.assessment_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER project_variable_closed_year_update BEFORE UPDATE ON project_variable
WHEN EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = OLD.assessment_id AND y.closed_at IS NOT NULL)
  OR EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = NEW.assessment_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER project_variable_closed_year_delete BEFORE DELETE ON project_variable
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = OLD.assessment_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
