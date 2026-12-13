-- foreign_keys: off
-- Versions of a written test's question (written-test-question-correction
-- design D1).
--
-- A correction taken over from the pool into a written online test adds a new
-- `test_question` row in the place of the one it replaces. The earlier row
-- stays for the attempts that hold it. `test_question` gains three columns:
--   supersedes  the row this version replaced, NULL for an original.
--   superseded  1 once a newer version replaced this row, 0 for the current
--               version; new attempts place only rows with 0.
--   treatment   how a superseded row counts for the attempts that hold it:
--               'graded' by its own correct answers, 'corrected' by the
--               current version's, answer for answer, 'credited' as correct
--               for everybody. Read only once the row is superseded.
--
-- Two versions of one question share their place and their pool question, so
-- both UNIQUE constraints hold only among current rows: partial unique
-- indexes over `superseded = 0`. A superseded row may weigh 0 (it no longer
-- counts for its attempts).
--
-- SQLite cannot change a UNIQUE or a CHECK in place, so `test_question` is
-- rebuilt as in 011, 023 and 024: new table, rows copied with their ids, old
-- table dropped, new one renamed, triggers recreated. No row is superseded
-- afterwards, so every attempt's score and total stay as they are.

-- Every trigger that reads `test_question` would keep it from being renamed:
-- those of `test_answer`, of `test_question` itself and of `question_grade`.
DROP TRIGGER test_answer_closed_year_insert;
DROP TRIGGER test_answer_closed_year_update;
DROP TRIGGER test_answer_closed_year_delete;
DROP TRIGGER test_question_closed_year_insert;
DROP TRIGGER test_question_closed_year_update;
DROP TRIGGER test_question_closed_year_delete;
DROP TRIGGER question_grade_closed_year_insert;
DROP TRIGGER question_grade_closed_year_update;
DROP TRIGGER question_grade_closed_year_delete;

-- test_question: the columns of 024 and the version link.
CREATE TABLE new_test_question (
  id INTEGER PRIMARY KEY,
  test_id INTEGER NOT NULL REFERENCES test (id) ON DELETE CASCADE,
  question_id INTEGER REFERENCES question (id) ON DELETE SET NULL,
  position INTEGER NOT NULL,            -- the order the teacher chose; each attempt shuffles it
  type TEXT NOT NULL CHECK (type IN ('multichoiceset', 'multichoice', 'truefalse', 'freetext')),
  name_de TEXT NOT NULL,
  name_en TEXT NOT NULL,
  text_de TEXT NOT NULL,                -- sanitized HTML, as the pool held it
  text_en TEXT NOT NULL,
  solution_de TEXT,                     -- sanitized HTML, as the pool held it
  solution_en TEXT,
  weight INTEGER NOT NULL DEFAULT 1,
  handout_group TEXT NOT NULL DEFAULT 'A' CHECK (handout_group IN ('A', 'B')),
  answer_lines INTEGER NOT NULL DEFAULT 6 CHECK (answer_lines BETWEEN 1 AND 40),
  supersedes INTEGER REFERENCES new_test_question (id),
  superseded INTEGER NOT NULL DEFAULT 0 CHECK (superseded IN (0, 1)),
  treatment TEXT NOT NULL DEFAULT 'graded' CHECK (treatment IN ('graded', 'corrected', 'credited')),
  CHECK (weight BETWEEN 1 AND 10 OR (superseded = 1 AND weight = 0)),
  CHECK (CASE WHEN type = 'freetext' THEN solution_de IS NOT NULL AND solution_en IS NOT NULL
              ELSE solution_de IS NULL AND solution_en IS NULL END)
);
INSERT INTO new_test_question (id, test_id, question_id, position, type, name_de, name_en, text_de, text_en, solution_de, solution_en, weight, handout_group, answer_lines)
  SELECT id, test_id, question_id, position, type, name_de, name_en, text_de, text_en, solution_de, solution_en, weight, handout_group, answer_lines FROM test_question;
DROP TABLE test_question;
ALTER TABLE new_test_question RENAME TO test_question;
CREATE UNIQUE INDEX test_question_place ON test_question (test_id, handout_group, position) WHERE superseded = 0;
CREATE UNIQUE INDEX test_question_pool ON test_question (test_id, handout_group, question_id) WHERE superseded = 0;
CREATE INDEX test_question_supersedes ON test_question (supersedes);

-- test_answer: its year through test_question_id (test_question), as in 010
CREATE TRIGGER test_answer_closed_year_insert BEFORE INSERT ON test_answer
WHEN EXISTS (SELECT 1 FROM test_question q JOIN test t ON t.id = q.test_id JOIN course k ON k.id = t.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE q.id = NEW.test_question_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER test_answer_closed_year_update BEFORE UPDATE ON test_answer
WHEN EXISTS (SELECT 1 FROM test_question q JOIN test t ON t.id = q.test_id JOIN course k ON k.id = t.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE q.id = OLD.test_question_id AND y.closed_at IS NOT NULL)
  OR EXISTS (SELECT 1 FROM test_question q JOIN test t ON t.id = q.test_id JOIN course k ON k.id = t.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE q.id = NEW.test_question_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER test_answer_closed_year_delete BEFORE DELETE ON test_answer
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM test_question q JOIN test t ON t.id = q.test_id JOIN course k ON k.id = t.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE q.id = OLD.test_question_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;

-- test_question: its year through test_id (test), as in 024. In a closed
-- year, a copy may still let go of a deleted question and nothing else; the
-- version link and the treatment are columns that have to stay too.
CREATE TRIGGER test_question_closed_year_insert BEFORE INSERT ON test_question
WHEN EXISTS (SELECT 1 FROM test t JOIN course k ON k.id = t.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE t.id = NEW.test_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER test_question_closed_year_update BEFORE UPDATE ON test_question
WHEN (EXISTS (SELECT 1 FROM test t JOIN course k ON k.id = t.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE t.id = OLD.test_id AND y.closed_at IS NOT NULL)
  OR EXISTS (SELECT 1 FROM test t JOIN course k ON k.id = t.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE t.id = NEW.test_id AND y.closed_at IS NOT NULL))
  AND NOT (OLD.question_id IS NOT NULL AND NEW.question_id IS NULL
    AND NOT EXISTS (SELECT 1 FROM question q WHERE q.id = OLD.question_id)
    AND NEW.id IS OLD.id AND NEW.test_id IS OLD.test_id AND NEW.position IS OLD.position AND NEW.type IS OLD.type
    AND NEW.name_de IS OLD.name_de AND NEW.name_en IS OLD.name_en AND NEW.text_de IS OLD.text_de AND NEW.text_en IS OLD.text_en
    AND NEW.solution_de IS OLD.solution_de AND NEW.solution_en IS OLD.solution_en
    AND NEW.weight IS OLD.weight AND NEW.handout_group IS OLD.handout_group AND NEW.answer_lines IS OLD.answer_lines
    AND NEW.supersedes IS OLD.supersedes AND NEW.superseded IS OLD.superseded AND NEW.treatment IS OLD.treatment)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER test_question_closed_year_delete BEFORE DELETE ON test_question
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM test t JOIN course k ON k.id = t.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE t.id = OLD.test_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;

-- question_grade: its year through test_question_id (test_question), as in 024
CREATE TRIGGER question_grade_closed_year_insert BEFORE INSERT ON question_grade
WHEN EXISTS (SELECT 1 FROM test_question q JOIN test t ON t.id = q.test_id JOIN course k ON k.id = t.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE q.id = NEW.test_question_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER question_grade_closed_year_update BEFORE UPDATE ON question_grade
WHEN EXISTS (SELECT 1 FROM test_question q JOIN test t ON t.id = q.test_id JOIN course k ON k.id = t.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE q.id = OLD.test_question_id AND y.closed_at IS NOT NULL)
  OR EXISTS (SELECT 1 FROM test_question q JOIN test t ON t.id = q.test_id JOIN course k ON k.id = t.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE q.id = NEW.test_question_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER question_grade_closed_year_delete BEFORE DELETE ON question_grade
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM test_question q JOIN test t ON t.id = q.test_id JOIN course k ON k.id = t.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE q.id = OLD.test_question_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
