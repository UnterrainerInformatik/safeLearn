-- A grading scale per course (`gradebook`, mcp-write-tools design D3): one
-- teacher moving a threshold no longer moves the grades of every course in
-- the instance. Each course holds its thresholds for grades 1 to 5 in percent;
-- a grade is reached at or above its threshold, grade 5 at 0.
--
-- Every course that exists now takes the global scale as it stands, so no
-- grade changes. A course created afterwards starts with the instance default
-- (`defaultScale` in gradebook.js), a course copied into the next school year
-- with the scale of the course it was copied from.
CREATE TABLE course_scale (
  course_id INTEGER NOT NULL REFERENCES course (id) ON DELETE CASCADE,
  grade INTEGER NOT NULL CHECK (grade BETWEEN 1 AND 5),
  min_percent REAL NOT NULL,
  PRIMARY KEY (course_id, grade)
);

INSERT INTO course_scale (course_id, grade, min_percent)
SELECT k.id, g.grade, g.min_percent FROM course k CROSS JOIN grading_scale g;

-- A closed year's scales stay as they are, like the rest of its courses
-- (exam-year-change D2). Inserting comes only with a new or copied course,
-- which the course's own trigger refuses in a closed year already. A delete
-- lets the retention purge through, as every other table's does.
CREATE TRIGGER course_scale_closed_year_insert BEFORE INSERT ON course_scale
WHEN EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = NEW.course_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER course_scale_closed_year_update BEFORE UPDATE ON course_scale
WHEN EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = OLD.course_id AND y.closed_at IS NOT NULL)
  OR EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = NEW.course_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER course_scale_closed_year_delete BEFORE DELETE ON course_scale
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = OLD.course_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;

-- The global scale is gone: nothing reads it any more (migration 019 read it
-- once, before this one).
DROP TABLE grading_scale;
