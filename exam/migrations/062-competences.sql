-- foreign_keys: off
-- The competences of a curriculum (`competences`, curriculum-competences
-- design D1, D2, D4, D5) and the third kind of exam, an oral exam required by
-- the teacher (`teacherexam`).
--
--   competence             a curriculum's competences in order; `semester` 1, 2
--                          or NULL for the whole year; who wrote it last
--   competence_page        ticks of a page, by curriculum and path
--   competence_setup       an online test's own ticks; the derived ones are
--                          computed
--   assessment_competence  a gradebook column's own ticks
--   test_competence        the same for an online test's column, which is the
--                          test's and has no `assessment` row
--   result_competence      the competences of one result of its own in an exam
--                          column; `manual_entry.own_competences` tells an own
--                          empty list from a result that follows its column
--
-- Every column, result and note keeps its id and its values.

-- SQLite cannot change a CHECK in place, so `assessment` is rebuilt as in
-- 061-exam-columns.sql: new table, rows copied with their ids, old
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
  kind TEXT NOT NULL CHECK (kind IN ('test', 'shorttest', 'plusminus', 'homework', 'presentation', 'project', 'projectmark', 'determinationexam', 'requestexam', 'teacherexam')),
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
  CHECK ((kind IN ('determinationexam', 'requestexam', 'teacherexam')) = (exam_mode IS NOT NULL))
);
INSERT INTO new_assessment (id, course_id, kind, name, held_on, max_points, created_at, project_id, released_at, weight, name_from_handout, due_follows, due_entry_id, exam_mode)
  SELECT id, course_id, kind, name, held_on, max_points, created_at, project_id, released_at, weight, name_from_handout, due_follows, due_entry_id, exam_mode FROM assessment;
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

-- A curriculum's competences. Its rows go with it.
CREATE TABLE competence (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  curriculum_id INTEGER NOT NULL REFERENCES curriculum (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  name TEXT NOT NULL COLLATE NOCASE,
  description TEXT NOT NULL DEFAULT '',
  semester INTEGER CHECK (semester IS NULL OR semester IN (1, 2)),
  written_at TEXT,
  written_by TEXT,
  written_via TEXT,
  UNIQUE (curriculum_id, name)
);
CREATE TABLE competence_page (
  competence_id INTEGER NOT NULL REFERENCES competence (id) ON DELETE CASCADE,
  curriculum_id INTEGER NOT NULL REFERENCES curriculum (id) ON DELETE CASCADE,
  path TEXT NOT NULL,
  PRIMARY KEY (competence_id, path)
);
CREATE INDEX competence_page_path ON competence_page (curriculum_id, path, competence_id);
CREATE TABLE competence_setup (
  competence_id INTEGER NOT NULL REFERENCES competence (id) ON DELETE CASCADE,
  setup_id INTEGER NOT NULL REFERENCES planned_setup (id) ON DELETE CASCADE,
  PRIMARY KEY (competence_id, setup_id)
);
CREATE INDEX competence_setup_setup ON competence_setup (setup_id, competence_id);

-- The gradebook's own ticks. A closed year's rows are refused like every row
-- of a year (010), except when their competence itself goes: curricula live
-- outside the years, so a closed one must not keep a competence from being
-- removed.
CREATE TABLE assessment_competence (
  assessment_id INTEGER NOT NULL REFERENCES assessment (id) ON DELETE CASCADE,
  competence_id INTEGER NOT NULL REFERENCES competence (id) ON DELETE CASCADE,
  PRIMARY KEY (assessment_id, competence_id)
);
CREATE INDEX assessment_competence_competence ON assessment_competence (competence_id);
CREATE TRIGGER assessment_competence_closed_year_insert BEFORE INSERT ON assessment_competence
WHEN EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = NEW.assessment_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER assessment_competence_closed_year_update BEFORE UPDATE ON assessment_competence
WHEN EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = OLD.assessment_id AND y.closed_at IS NOT NULL)
  OR EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = NEW.assessment_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER assessment_competence_closed_year_delete BEFORE DELETE ON assessment_competence
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM competence WHERE id = OLD.competence_id)
  AND EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = OLD.assessment_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;

CREATE TABLE test_competence (
  test_id INTEGER NOT NULL REFERENCES test (id) ON DELETE CASCADE,
  competence_id INTEGER NOT NULL REFERENCES competence (id) ON DELETE CASCADE,
  PRIMARY KEY (test_id, competence_id)
);
CREATE INDEX test_competence_competence ON test_competence (competence_id);
CREATE TRIGGER test_competence_closed_year_insert BEFORE INSERT ON test_competence
WHEN EXISTS (SELECT 1 FROM test t JOIN course k ON k.id = t.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE t.id = NEW.test_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER test_competence_closed_year_update BEFORE UPDATE ON test_competence
WHEN EXISTS (SELECT 1 FROM test t JOIN course k ON k.id = t.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE t.id = OLD.test_id AND y.closed_at IS NOT NULL)
  OR EXISTS (SELECT 1 FROM test t JOIN course k ON k.id = t.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE t.id = NEW.test_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER test_competence_closed_year_delete BEFORE DELETE ON test_competence
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM competence WHERE id = OLD.competence_id)
  AND EXISTS (SELECT 1 FROM test t JOIN course k ON k.id = t.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE t.id = OLD.test_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;

ALTER TABLE manual_entry ADD COLUMN own_competences INTEGER NOT NULL DEFAULT 0 CHECK (own_competences IN (0, 1));
CREATE TABLE result_competence (
  result_id INTEGER NOT NULL REFERENCES manual_entry (id) ON DELETE CASCADE,
  competence_id INTEGER NOT NULL REFERENCES competence (id) ON DELETE CASCADE,
  PRIMARY KEY (result_id, competence_id)
);
CREATE INDEX result_competence_competence ON result_competence (competence_id);
CREATE TRIGGER result_competence_closed_year_insert BEFORE INSERT ON result_competence
WHEN EXISTS (SELECT 1 FROM manual_entry m JOIN assessment a ON a.id = m.assessment_id JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE m.id = NEW.result_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER result_competence_closed_year_update BEFORE UPDATE ON result_competence
WHEN EXISTS (SELECT 1 FROM manual_entry m JOIN assessment a ON a.id = m.assessment_id JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE m.id = OLD.result_id AND y.closed_at IS NOT NULL)
  OR EXISTS (SELECT 1 FROM manual_entry m JOIN assessment a ON a.id = m.assessment_id JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE m.id = NEW.result_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER result_competence_closed_year_delete BEFORE DELETE ON result_competence
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM competence WHERE id = OLD.competence_id)
  AND EXISTS (SELECT 1 FROM manual_entry m JOIN assessment a ON a.id = m.assessment_id JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE m.id = OLD.result_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
