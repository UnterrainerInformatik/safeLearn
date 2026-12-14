-- A homework's handout (`homework-handout`, homework-handout design D1): the
-- homework stays a row of `assessment` with `kind = 'homework'`, and these
-- tables hang off it.
--
--   homework_handout   at most one row per homework. `path` is the corpus
--                      path of its handout, NULL once the handout is removed,
--                      so that `visible_from` (the ISO day from which the
--                      course's students are served it) is kept.
--   homework_variable  the values of the handout's variables, one list per
--                      homework, as `project_variable` is per project.
--                      `CLASS`, `DATE` and `DUE_DATE` are computed and never
--                      stored.
--
-- Rows are taken only for a homework, and both tables get the closed-year
-- triggers 010-year-change.sql asks of a table with a path to `school_year`,
-- through `assessment.course_id`. Only adds tables, so every existing
-- homework reads as having no handout.

CREATE TABLE homework_handout (
  assessment_id INTEGER PRIMARY KEY REFERENCES assessment (id) ON DELETE CASCADE,
  path TEXT CHECK (path IS NULL OR path <> ''),
  visible_from TEXT NOT NULL CHECK (visible_from GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]')
);
-- The attachment gate asks for the visible handouts at every request of a student.
CREATE INDEX homework_handout_visible_from ON homework_handout (visible_from);

CREATE TABLE homework_variable (
  assessment_id INTEGER NOT NULL REFERENCES assessment (id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (name GLOB '[A-Z]*' AND name NOT GLOB '*[^A-Z0-9_]*'),
  value TEXT NOT NULL CHECK (value <> ''),
  PRIMARY KEY (assessment_id, name)
);

-- Only a homework takes them: a column of another kind is refused on insert.
CREATE TRIGGER homework_handout_homework_only BEFORE INSERT ON homework_handout
WHEN NOT EXISTS (SELECT 1 FROM assessment WHERE id = NEW.assessment_id AND kind = 'homework')
BEGIN SELECT RAISE(ABORT, 'exam: not a homework'); END;
CREATE TRIGGER homework_variable_homework_only BEFORE INSERT ON homework_variable
WHEN NOT EXISTS (SELECT 1 FROM assessment WHERE id = NEW.assessment_id AND kind = 'homework')
BEGIN SELECT RAISE(ABORT, 'exam: not a homework'); END;

-- homework_handout: its year through assessment_id (assessment)
CREATE TRIGGER homework_handout_closed_year_insert BEFORE INSERT ON homework_handout
WHEN EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = NEW.assessment_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER homework_handout_closed_year_update BEFORE UPDATE ON homework_handout
WHEN EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = OLD.assessment_id AND y.closed_at IS NOT NULL)
  OR EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = NEW.assessment_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER homework_handout_closed_year_delete BEFORE DELETE ON homework_handout
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = OLD.assessment_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;

-- homework_variable: its year through assessment_id (assessment)
CREATE TRIGGER homework_variable_closed_year_insert BEFORE INSERT ON homework_variable
WHEN EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = NEW.assessment_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER homework_variable_closed_year_update BEFORE UPDATE ON homework_variable
WHEN EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = OLD.assessment_id AND y.closed_at IS NOT NULL)
  OR EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = NEW.assessment_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER homework_variable_closed_year_delete BEFORE DELETE ON homework_variable
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = OLD.assessment_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
