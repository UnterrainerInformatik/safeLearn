-- foreign_keys: off
-- Exams as gradebook columns (`gradebook`, grade-mean-categories design D9,
-- D10): the column kinds `determinationexam` and `requestexam`, the mode an
-- exam counts by, and the categories it covers - for the column, and for a
-- single student's result where it has its own.
--
--   assessment.exam_mode    `counts` or `replaces`, set exactly for the two
--                           exam kinds
--   assessment_cover        one row per category an exam column covers, in
--                           full: a new column gets all seven
--   manual_entry.exam_mode  a result's own mode; NULL follows its column
--   result_cover            one row per category a result covers on its own;
--                           none follows its column. A result with its own
--                           carries both, mode and the full list.
--
-- Every column, result and note keeps its id and its values, so no stored
-- result changes.

-- SQLite cannot change a CHECK in place, so `assessment` is rebuilt as in
-- 014-presentations-projects.sql: new table, rows copied with their ids, old
-- table dropped, new one renamed. The runner does this with foreign keys off
-- and checks every reference before the commit; every table that references
-- `assessment` keeps doing so by name.
--
-- Some fifty triggers of other tables read `assessment` by now. A rename
-- checks every trigger of the schema and would refuse while the name is
-- missing, so it runs in the legacy mode, which leaves them alone: they name
-- the table that is there again right after. The triggers on `assessment`
-- itself go with the old table and are created again below, unchanged.
CREATE TABLE new_assessment (
  id INTEGER PRIMARY KEY,
  course_id INTEGER NOT NULL REFERENCES course (id),
  kind TEXT NOT NULL CHECK (kind IN ('test', 'shorttest', 'plusminus', 'homework', 'presentation', 'project', 'projectmark', 'determinationexam', 'requestexam')),
  name TEXT NOT NULL,
  held_on TEXT NOT NULL,                -- ISO date; decides the semester (a mark column follows its project's)
  max_points REAL CHECK (max_points IS NULL OR max_points > 0),
  created_at TEXT NOT NULL,
  -- A `projectmark` column's project; NULL for every other column.
  project_id INTEGER REFERENCES assessment (id),
  released_at TEXT,
  weight INTEGER NOT NULL DEFAULT 100 CHECK (weight BETWEEN 0 AND 200),
  name_from_handout INTEGER NOT NULL DEFAULT 0 CHECK (name_from_handout IN (0, 1)),
  due_follows INTEGER NOT NULL DEFAULT 0 CHECK (due_follows IN (0, 1)),
  due_entry_id INTEGER,
  -- How an exam counts in the categories it covers; NULL for every other column.
  exam_mode TEXT CHECK (exam_mode IS NULL OR exam_mode IN ('counts', 'replaces')),
  CHECK ((kind = 'projectmark') = (project_id IS NOT NULL)),
  CHECK ((kind IN ('determinationexam', 'requestexam')) = (exam_mode IS NOT NULL))
);
INSERT INTO new_assessment (id, course_id, kind, name, held_on, max_points, created_at, project_id, released_at, weight, name_from_handout, due_follows, due_entry_id)
  SELECT id, course_id, kind, name, held_on, max_points, created_at, project_id, released_at, weight, name_from_handout, due_follows, due_entry_id FROM assessment;
DROP TABLE assessment;
PRAGMA legacy_alter_table = ON;
ALTER TABLE new_assessment RENAME TO assessment;
PRAGMA legacy_alter_table = OFF;
CREATE INDEX assessment_course ON assessment (course_id, held_on);
CREATE INDEX assessment_project ON assessment (project_id);

-- The triggers on `assessment`, dropped with it, all as before: the closed
-- year's (010, 031, 053), the planned work's (056) and the submission
-- platform's (038).
CREATE TRIGGER assessment_closed_year_insert BEFORE INSERT ON assessment
WHEN EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = NEW.course_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER assessment_closed_year_update BEFORE UPDATE ON assessment
WHEN EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = OLD.course_id AND y.closed_at IS NOT NULL)
  OR EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = NEW.course_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER assessment_closed_year_delete BEFORE DELETE ON assessment
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = OLD.course_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER course_planned_work_gone AFTER DELETE ON assessment
BEGIN DELETE FROM course_planned WHERE assessment_id = OLD.id; END;
CREATE TRIGGER submission_assignment_follow AFTER UPDATE OF name, held_on ON assessment
WHEN OLD.name IS NOT NEW.name OR OLD.held_on IS NOT NEW.held_on
BEGIN
  UPDATE submission_assignment SET state = 'stale', error = NULL, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE assessment_id = NEW.id AND state IN ('created', 'stale');
END;

-- The categories an exam column covers. Stored in full and not as "all", so a
-- later change of what "all" means moves no old exam; a category its course
-- does not use stays in the list and is ignored when counting. A closed
-- year's rows are refused like every row of a year (010).
CREATE TABLE assessment_cover (
  assessment_id INTEGER NOT NULL REFERENCES assessment (id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('onlineTests', 'manualTests', 'shortTests', 'presentations', 'projects', 'participation', 'homework')),
  PRIMARY KEY (assessment_id, category)
);
CREATE TRIGGER assessment_cover_closed_year_insert BEFORE INSERT ON assessment_cover
WHEN EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = NEW.assessment_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER assessment_cover_closed_year_update BEFORE UPDATE ON assessment_cover
WHEN EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = OLD.assessment_id AND y.closed_at IS NOT NULL)
  OR EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = NEW.assessment_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER assessment_cover_closed_year_delete BEFORE DELETE ON assessment_cover
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = OLD.assessment_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;

-- A result's own reach in an exam column: its mode here, its categories in
-- `result_cover`. Both empty means the result follows its column.
ALTER TABLE manual_entry ADD COLUMN exam_mode TEXT CHECK (exam_mode IS NULL OR exam_mode IN ('counts', 'replaces'));
CREATE TABLE result_cover (
  result_id INTEGER NOT NULL REFERENCES manual_entry (id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('onlineTests', 'manualTests', 'shortTests', 'presentations', 'projects', 'participation', 'homework')),
  PRIMARY KEY (result_id, category)
);
CREATE TRIGGER result_cover_closed_year_insert BEFORE INSERT ON result_cover
WHEN EXISTS (SELECT 1 FROM manual_entry m JOIN assessment a ON a.id = m.assessment_id JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE m.id = NEW.result_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER result_cover_closed_year_update BEFORE UPDATE ON result_cover
WHEN EXISTS (SELECT 1 FROM manual_entry m JOIN assessment a ON a.id = m.assessment_id JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE m.id = OLD.result_id AND y.closed_at IS NOT NULL)
  OR EXISTS (SELECT 1 FROM manual_entry m JOIN assessment a ON a.id = m.assessment_id JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE m.id = NEW.result_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER result_cover_closed_year_delete BEFORE DELETE ON result_cover
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM manual_entry m JOIN assessment a ON a.id = m.assessment_id JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE m.id = OLD.result_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
