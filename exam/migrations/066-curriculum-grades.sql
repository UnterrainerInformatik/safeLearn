-- One curriculum per subject over all its grades (`curriculum-grades`,
-- subject-curriculum design 2, 5, 9).
--
--   curriculum_block.grade            the grade a block is taught in, 1 to 9
--   legal_competence.grade            the grade the regulation names, with the
--                                     `semester` it has had since 063
--   legal_competence.taught_grade     the grade the school teaches it in, NULL
--   legal_competence.taught_semester  while it is taught where the regulation
--                                     says; with a grade, NULL is the whole year
--   competence.grade                  a grade of its own, NULL while it follows
--                                     its legal competence; never NULL without one
--   forecast.grade                    the grade a lesson plan belongs to
--   course_block                      a block of another grade a course takes
--                                     in; `by` and `at` say who did and when
--
-- SQLite adds no NOT NULL column without a default, and a default would hide a
-- writer that forgot the grade: the columns are nullable and triggers refuse a
-- row without one.
--
-- Every row gets its grade: the trailing digit of its curriculum's name, else
-- the grade of the classes whose courses use the curriculum when they agree,
-- else 1. Curricula whose names differ only in that digit (`WMC 4`, `WMC 5`)
-- become one: the one with the lowest id stays and takes the name without the
-- digit, the others' rows move to it under their ids, the courses follow, and
-- the emptied curricula go. A single one (`POSE 3`) is renamed the same way.
-- A name that another curriculum has already stays as it is.
--
-- Where two rows would then carry one name - a competence, a legal competence,
-- a lesson plan, an online test -, the one of the higher grade gets ` (5)`
-- behind it. Where two curricula hold settings or the mark "test required" for
-- one page, those of the lower grade stand.
ALTER TABLE curriculum_block ADD COLUMN grade INTEGER CHECK (grade IS NULL OR grade BETWEEN 1 AND 9);
ALTER TABLE legal_competence ADD COLUMN grade INTEGER CHECK (grade IS NULL OR grade BETWEEN 1 AND 9);
ALTER TABLE legal_competence ADD COLUMN taught_grade INTEGER CHECK (taught_grade IS NULL OR taught_grade BETWEEN 1 AND 9);
ALTER TABLE legal_competence ADD COLUMN taught_semester INTEGER CHECK (taught_semester IS NULL OR taught_semester IN (1, 2));
ALTER TABLE competence ADD COLUMN grade INTEGER CHECK (grade IS NULL OR grade BETWEEN 1 AND 9);
ALTER TABLE forecast ADD COLUMN grade INTEGER CHECK (grade IS NULL OR grade BETWEEN 1 AND 9);

-- The grade of every curriculum there is. `digit` is the trailing digit of a
-- name such as `WMC 4` or `WMC4`, not of `Mathe 10`; `base` the name without it.
CREATE TEMP TABLE curriculum_grade_066 AS
SELECT c.id,
       CASE WHEN length(c.name) >= 2 AND substr(c.name, -1) GLOB '[1-9]' AND substr(c.name, -2, 1) NOT GLOB '[0-9]'
                 AND rtrim(substr(c.name, 1, length(c.name) - 1)) <> ''
            THEN CAST(substr(c.name, -1) AS INTEGER) END AS digit,
       rtrim(substr(c.name, 1, length(c.name) - 1)) AS base,
       (SELECT CASE WHEN COUNT(DISTINCT substr(cl.name, 1, 1)) = 1 THEN CAST(MIN(substr(cl.name, 1, 1)) AS INTEGER) END
          FROM course k JOIN class cl ON cl.id = k.class_id
         WHERE k.curriculum_id = c.id AND substr(cl.name, 1, 1) GLOB '[1-9]') AS class_grade
  FROM curriculum c;

UPDATE curriculum_block SET grade = (SELECT COALESCE(g.digit, g.class_grade, 1) FROM curriculum_grade_066 g WHERE g.id = curriculum_block.curriculum_id);
UPDATE legal_competence SET grade = (SELECT COALESCE(g.digit, g.class_grade, 1) FROM curriculum_grade_066 g WHERE g.id = legal_competence.curriculum_id);
UPDATE forecast SET grade = (SELECT COALESCE(g.digit, g.class_grade, 1) FROM curriculum_grade_066 g WHERE g.id = forecast.curriculum_id);
UPDATE competence SET grade = (SELECT COALESCE(g.digit, g.class_grade, 1) FROM curriculum_grade_066 g WHERE g.id = competence.curriculum_id)
  WHERE legal_id IS NULL;

-- The curricula named with a digit, each with the one it becomes part of: the
-- lowest id among those of its name without the digit - itself for a single one.
CREATE TEMP TABLE curriculum_merge_066 AS
SELECT g.id, g.digit AS grade, g.base,
       (SELECT MIN(o.id) FROM curriculum_grade_066 o WHERE o.digit IS NOT NULL AND o.base = g.base COLLATE NOCASE) AS keeper
  FROM curriculum_grade_066 g WHERE g.digit IS NOT NULL;

-- One name twice after the merge: the row of the higher grade says its grade.
UPDATE competence SET name = substr(name, 1, 76) || ' (' || (SELECT m.grade FROM curriculum_merge_066 m WHERE m.id = competence.curriculum_id) || ')'
  WHERE EXISTS (SELECT 1 FROM competence o JOIN curriculum_merge_066 lower ON lower.id = o.curriculum_id JOIN curriculum_merge_066 own ON own.id = competence.curriculum_id
                 WHERE lower.keeper = own.keeper AND lower.grade < own.grade AND o.name = competence.name);
UPDATE legal_competence SET name = substr(name, 1, 76) || ' (' || (SELECT m.grade FROM curriculum_merge_066 m WHERE m.id = legal_competence.curriculum_id) || ')'
  WHERE EXISTS (SELECT 1 FROM legal_competence o JOIN curriculum_merge_066 lower ON lower.id = o.curriculum_id JOIN curriculum_merge_066 own ON own.id = legal_competence.curriculum_id
                 WHERE lower.keeper = own.keeper AND lower.grade < own.grade AND o.name = legal_competence.name);
UPDATE forecast SET name = substr(name, 1, 76) || ' (' || (SELECT m.grade FROM curriculum_merge_066 m WHERE m.id = forecast.curriculum_id) || ')'
  WHERE EXISTS (SELECT 1 FROM forecast o JOIN curriculum_merge_066 lower ON lower.id = o.curriculum_id JOIN curriculum_merge_066 own ON own.id = forecast.curriculum_id
                 WHERE lower.keeper = own.keeper AND lower.grade < own.grade AND o.name = forecast.name);

-- An online test is found by its title: the one of the higher grade is renamed
-- wherever it stands, as `renameTest` of `exam/planned-setup.js` does.
CREATE TEMP TABLE setup_renamed_066 AS
SELECT s.id FROM planned_setup s JOIN curriculum_merge_066 own ON own.id = s.curriculum_id
 WHERE s.kind = 'onlinetest'
   AND EXISTS (SELECT 1 FROM planned_setup o JOIN curriculum_merge_066 lower ON lower.id = o.curriculum_id
                WHERE lower.keeper = own.keeper AND lower.grade < own.grade AND o.kind = 'onlinetest' AND o.title = s.title);
UPDATE planned_setup SET title = substr(title, 1, 196) || ' (' || (SELECT m.grade FROM curriculum_merge_066 m WHERE m.id = planned_setup.curriculum_id) || ')'
  WHERE id IN (SELECT id FROM setup_renamed_066);
UPDATE curriculum_item SET text = (SELECT s.title FROM planned_setup s WHERE s.id = curriculum_item.setup_id) WHERE setup_id IN (SELECT id FROM setup_renamed_066);
UPDATE forecast_entry SET text = (SELECT s.title FROM planned_setup s WHERE s.id = forecast_entry.setup_id) WHERE setup_id IN (SELECT id FROM setup_renamed_066);
UPDATE plan_entry SET text = (SELECT s.title FROM planned_setup s WHERE s.id = plan_entry.setup_id)
  WHERE setup_id IN (SELECT id FROM setup_renamed_066) AND awaits IS NOT NULL
    AND course_id IN (SELECT k.id FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE y.closed_at IS NULL);

-- The settings of one page in two of the curricula: those of the lower grade
-- stand, and what names the others names them.
CREATE TEMP TABLE setup_dropped_066 AS
SELECT s.id,
       (SELECT o.id FROM planned_setup o JOIN curriculum_merge_066 lower ON lower.id = o.curriculum_id
         WHERE lower.keeper = own.keeper AND o.kind = 'page' AND o.path = s.path ORDER BY lower.grade, o.id LIMIT 1) AS kept
  FROM planned_setup s JOIN curriculum_merge_066 own ON own.id = s.curriculum_id
 WHERE s.kind = 'page'
   AND EXISTS (SELECT 1 FROM planned_setup o JOIN curriculum_merge_066 lower ON lower.id = o.curriculum_id
                WHERE lower.keeper = own.keeper AND lower.grade < own.grade AND o.kind = 'page' AND o.path = s.path);
INSERT OR IGNORE INTO competence_setup (competence_id, setup_id)
  SELECT t.competence_id, d.kept FROM competence_setup t JOIN setup_dropped_066 d ON d.id = t.setup_id;
DELETE FROM planned_setup WHERE id IN (SELECT id FROM setup_dropped_066);

-- The mark "test required" is by curriculum and path: once per page.
INSERT OR IGNORE INTO curriculum_test_slide (curriculum_id, path)
  SELECT m.keeper, s.path FROM curriculum_test_slide s JOIN curriculum_merge_066 m ON m.id = s.curriculum_id WHERE m.keeper <> m.id;
DELETE FROM curriculum_test_slide WHERE curriculum_id IN (SELECT id FROM curriculum_merge_066 WHERE keeper <> id);

-- The rows move under their ids. The legal competences go first: a competence
-- and its legal competence belong to one curriculum (063).
UPDATE curriculum_block SET curriculum_id = (SELECT m.keeper FROM curriculum_merge_066 m WHERE m.id = curriculum_block.curriculum_id)
  WHERE curriculum_id IN (SELECT id FROM curriculum_merge_066 WHERE keeper <> id);
UPDATE legal_competence SET curriculum_id = (SELECT m.keeper FROM curriculum_merge_066 m WHERE m.id = legal_competence.curriculum_id)
  WHERE curriculum_id IN (SELECT id FROM curriculum_merge_066 WHERE keeper <> id);
UPDATE competence SET curriculum_id = (SELECT m.keeper FROM curriculum_merge_066 m WHERE m.id = competence.curriculum_id)
  WHERE curriculum_id IN (SELECT id FROM curriculum_merge_066 WHERE keeper <> id);
UPDATE competence_page SET curriculum_id = (SELECT m.keeper FROM curriculum_merge_066 m WHERE m.id = competence_page.curriculum_id)
  WHERE curriculum_id IN (SELECT id FROM curriculum_merge_066 WHERE keeper <> id);
UPDATE planned_setup SET curriculum_id = (SELECT m.keeper FROM curriculum_merge_066 m WHERE m.id = planned_setup.curriculum_id)
  WHERE curriculum_id IN (SELECT id FROM curriculum_merge_066 WHERE keeper <> id);
UPDATE forecast SET curriculum_id = (SELECT m.keeper FROM curriculum_merge_066 m WHERE m.id = forecast.curriculum_id)
  WHERE curriculum_id IN (SELECT id FROM curriculum_merge_066 WHERE keeper <> id);

-- The courses follow, those of closed years too, and keep what they did
-- earlier: both triggers on `course` step aside for this one statement and
-- come back as they were (048, 065).
DROP TRIGGER course_closed_year_update;
DROP TRIGGER course_done_earlier_other_curriculum;
UPDATE course SET curriculum_id = (SELECT m.keeper FROM curriculum_merge_066 m WHERE m.id = course.curriculum_id)
  WHERE curriculum_id IN (SELECT id FROM curriculum_merge_066 WHERE keeper <> id);
CREATE TRIGGER course_closed_year_update BEFORE UPDATE ON course
WHEN EXISTS (SELECT 1 FROM class c JOIN school_year y ON y.id = c.school_year_id WHERE c.id = OLD.class_id AND y.closed_at IS NOT NULL)
  OR EXISTS (SELECT 1 FROM class c JOIN school_year y ON y.id = c.school_year_id WHERE c.id = NEW.class_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER course_done_earlier_other_curriculum AFTER UPDATE OF curriculum_id ON course
WHEN OLD.curriculum_id IS NOT NEW.curriculum_id
BEGIN DELETE FROM course_done_earlier WHERE course_id = NEW.id; END;

DELETE FROM curriculum WHERE id IN (SELECT id FROM curriculum_merge_066 WHERE keeper <> id);
UPDATE curriculum SET name = (SELECT m.base FROM curriculum_merge_066 m WHERE m.id = curriculum.id)
  WHERE id IN (SELECT keeper FROM curriculum_merge_066)
    AND NOT EXISTS (SELECT 1 FROM curriculum o, curriculum_merge_066 m WHERE m.id = curriculum.id AND o.id <> curriculum.id AND o.name = m.base);

-- The order every reader relies on (`exam/competences.js`): the legal
-- competences by grade, the competences by their legal competence, those
-- without one last by grade; positions dense per curriculum.
UPDATE legal_competence SET position = ranked.place
  FROM (SELECT id, ROW_NUMBER() OVER (PARTITION BY curriculum_id ORDER BY grade, position, id) - 1 AS place FROM legal_competence) ranked
 WHERE ranked.id = legal_competence.id;
UPDATE competence SET position = ranked.place
  FROM (SELECT c.id, ROW_NUMBER() OVER (PARTITION BY c.curriculum_id ORDER BY l.id IS NULL, l.position, l.id, c.grade, c.position, c.id) - 1 AS place
          FROM competence c LEFT JOIN legal_competence l ON l.id = c.legal_id) ranked
 WHERE ranked.id = competence.id;

DROP TABLE setup_dropped_066;
DROP TABLE setup_renamed_066;
DROP TABLE curriculum_merge_066;
DROP TABLE curriculum_grade_066;

DROP INDEX curriculum_block_curriculum;
CREATE INDEX curriculum_block_curriculum ON curriculum_block (curriculum_id, grade, semester, position);

-- No row without its grade from here on.
CREATE TRIGGER curriculum_block_grade_insert BEFORE INSERT ON curriculum_block
WHEN NEW.grade IS NULL
BEGIN SELECT RAISE(ABORT, 'exam: block without a grade'); END;
CREATE TRIGGER curriculum_block_grade_update BEFORE UPDATE OF grade ON curriculum_block
WHEN NEW.grade IS NULL
BEGIN SELECT RAISE(ABORT, 'exam: block without a grade'); END;
CREATE TRIGGER legal_competence_grade_insert BEFORE INSERT ON legal_competence
WHEN NEW.grade IS NULL
BEGIN SELECT RAISE(ABORT, 'exam: legal competence without a grade'); END;
CREATE TRIGGER legal_competence_grade_update BEFORE UPDATE OF grade ON legal_competence
WHEN NEW.grade IS NULL
BEGIN SELECT RAISE(ABORT, 'exam: legal competence without a grade'); END;
CREATE TRIGGER forecast_grade_insert BEFORE INSERT ON forecast
WHEN NEW.grade IS NULL
BEGIN SELECT RAISE(ABORT, 'exam: lesson plan without a grade'); END;
CREATE TRIGGER forecast_grade_update BEFORE UPDATE OF grade ON forecast
WHEN NEW.grade IS NULL
BEGIN SELECT RAISE(ABORT, 'exam: lesson plan without a grade'); END;
CREATE TRIGGER competence_grade_insert BEFORE INSERT ON competence
WHEN NEW.grade IS NULL AND NEW.legal_id IS NULL
BEGIN SELECT RAISE(ABORT, 'exam: competence without a grade'); END;
CREATE TRIGGER competence_grade_update BEFORE UPDATE OF grade, legal_id ON competence
WHEN NEW.grade IS NULL AND NEW.legal_id IS NULL
BEGIN SELECT RAISE(ABORT, 'exam: competence without a grade'); END;

-- A legal competence that goes leaves its competences without one (063): each
-- that followed it keeps the grade it was taught in as its own.
CREATE TRIGGER legal_competence_gone_grade BEFORE DELETE ON legal_competence
BEGIN UPDATE competence SET grade = COALESCE(OLD.taught_grade, OLD.grade) WHERE legal_id = OLD.id AND grade IS NULL; END;

-- The blocks of another grade a course takes in. Gone with the course and with
-- the block.
CREATE TABLE course_block (
  course_id INTEGER NOT NULL REFERENCES course (id) ON DELETE CASCADE,
  block_id INTEGER NOT NULL REFERENCES curriculum_block (id) ON DELETE CASCADE,
  by TEXT,
  at TEXT NOT NULL,
  PRIMARY KEY (course_id, block_id)
);
CREATE INDEX course_block_block ON course_block (block_id);

-- The year: through `course_id` (course, class), as in 065. A closed year's
-- row still goes with its block: curricula live outside the years (062).
CREATE TRIGGER course_block_closed_year_insert BEFORE INSERT ON course_block
WHEN EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = NEW.course_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER course_block_closed_year_update BEFORE UPDATE ON course_block
WHEN EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id IN (OLD.course_id, NEW.course_id) AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER course_block_closed_year_delete BEFORE DELETE ON course_block
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM curriculum_block WHERE id = OLD.block_id)
  AND EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = OLD.course_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;

-- Another curriculum, or none: what was taken in of the old one says nothing of it.
CREATE TRIGGER course_block_other_curriculum AFTER UPDATE OF curriculum_id ON course
WHEN OLD.curriculum_id IS NOT NEW.curriculum_id
BEGIN DELETE FROM course_block WHERE course_id = NEW.id; END;
