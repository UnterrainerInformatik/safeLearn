-- An online attempt is written one question at a time and only forward
-- (exam-one-question-forward D1, D8).
--
--   attempt_question.closed_at  when the student went on from the question;
--                               null while it is open
--   attempt_question.deferred   1 once the question was put off with "Later"
--                               or opened again by a teacher: it cannot be put
--                               off (again)
--   attempt_question.queue      the place among the open questions; the open
--                               one with the smallest is the current one.
--                               Starts as `position`; putting off and opening
--                               again move it behind every other
--
--   attempt_reopen              every closed question a teacher opened again
--                               for a student: which, who and when
--
-- Every attempt there is starts with nothing closed, so one still running goes
-- on at its first question with its answers kept. `queue` is filled in closed
-- years too: the closed-year trigger steps aside for the update and comes back
-- unchanged (053-homework-due-follows.sql).

ALTER TABLE attempt_question ADD COLUMN closed_at TEXT;
ALTER TABLE attempt_question ADD COLUMN deferred INTEGER NOT NULL DEFAULT 0 CHECK (deferred IN (0, 1));
ALTER TABLE attempt_question ADD COLUMN queue INTEGER NOT NULL DEFAULT 0;

DROP TRIGGER attempt_question_closed_year_update;

UPDATE attempt_question SET queue = position;

CREATE TRIGGER attempt_question_closed_year_update BEFORE UPDATE ON attempt_question
WHEN EXISTS (SELECT 1 FROM attempt t0 JOIN test t ON t.id = t0.test_id JOIN course k ON k.id = t.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE t0.id = OLD.attempt_id AND y.closed_at IS NOT NULL)
  OR EXISTS (SELECT 1 FROM attempt t0 JOIN test t ON t.id = t0.test_id JOIN course k ON k.id = t.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE t0.id = NEW.attempt_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;

CREATE TABLE attempt_reopen (
  id INTEGER PRIMARY KEY,
  attempt_id INTEGER NOT NULL REFERENCES attempt (id) ON DELETE CASCADE,
  test_question_id INTEGER NOT NULL REFERENCES test_question (id) ON DELETE CASCADE,
  by TEXT NOT NULL CHECK (length(by) BETWEEN 1 AND 256),
  at TEXT NOT NULL
);
CREATE INDEX attempt_reopen_attempt ON attempt_reopen (attempt_id);
CREATE INDEX attempt_reopen_question ON attempt_reopen (test_question_id);

-- attempt_reopen: its year through attempt_id (attempt)
CREATE TRIGGER attempt_reopen_closed_year_insert BEFORE INSERT ON attempt_reopen
WHEN EXISTS (SELECT 1 FROM attempt t0 JOIN test t ON t.id = t0.test_id JOIN course k ON k.id = t.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE t0.id = NEW.attempt_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER attempt_reopen_closed_year_update BEFORE UPDATE ON attempt_reopen
WHEN EXISTS (SELECT 1 FROM attempt t0 JOIN test t ON t.id = t0.test_id JOIN course k ON k.id = t.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE t0.id = OLD.attempt_id AND y.closed_at IS NOT NULL)
  OR EXISTS (SELECT 1 FROM attempt t0 JOIN test t ON t.id = t0.test_id JOIN course k ON k.id = t.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE t0.id = NEW.attempt_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER attempt_reopen_closed_year_delete BEFORE DELETE ON attempt_reopen
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM attempt t0 JOIN test t ON t.id = t0.test_id JOIN course k ON k.id = t.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE t0.id = OLD.attempt_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
