-- The graded work a curriculum plans (`planned-assessments`,
-- assessments-from-planning design D2).
--
--   planned_setup           what a planned item brings along for every class,
--                           by curriculum and page - or, for an online test,
--                           which has no page, by its title: the template of
--                           its repository, a duration in minutes, a
--                           project's length in days. No row means defaults.
--   planned_setup_category  the units an online test asks about: categories
--                           of the question pool
--   setup_id                on curriculum items, lesson plan entries and
--                           lesson log entries: the online test a `text` is.
--                           `text` holds its title. No foreign key, like
--                           `item_id` (045); `exam/planned-setup.js` deletes
--                           a setup no item and no entry names any more.
--   plan_entry.awaits       the type of planned graded work that waits in
--                           its lesson because it cannot be created yet
--   course_planned          what a course did with a planned item: `created`
--                           names the gradebook column (`assessment_id`) and,
--                           for a test, the test; `skipped` took it out of
--                           this course. `lineage` is the lesson plan entry
--                           taken over (048), `confirmed_at` when the teacher
--                           confirmed what only a person can judge,
--                           `no_repository` a project that needs none.
--
-- No foreign key on `assessment_id` and `test_id`, which a closed year's
-- triggers would refuse to clear: a `created` row goes with its work by the
-- triggers below, so the item is planned again. Only adds; every existing row
-- reads as before.

CREATE TABLE planned_setup (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  curriculum_id INTEGER NOT NULL REFERENCES curriculum (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('page', 'onlinetest')),
  path TEXT CHECK (path IS NULL OR path <> ''),
  title TEXT COLLATE NOCASE CHECK (title IS NULL OR length(title) BETWEEN 1 AND 200),
  template TEXT CHECK (template IS NULL OR length(template) BETWEEN 1 AND 200),
  duration_min INTEGER CHECK (duration_min IS NULL OR duration_min BETWEEN 1 AND 600),
  length_days INTEGER CHECK (length_days IS NULL OR length_days BETWEEN 1 AND 366),
  CHECK ((kind = 'page') = (path IS NOT NULL)),
  CHECK ((kind = 'onlinetest') = (title IS NOT NULL)),
  UNIQUE (curriculum_id, path),
  UNIQUE (curriculum_id, title)
);

CREATE TABLE planned_setup_category (
  setup_id INTEGER NOT NULL REFERENCES planned_setup (id) ON DELETE CASCADE,
  category_id INTEGER NOT NULL REFERENCES question_category (id) ON DELETE CASCADE,
  PRIMARY KEY (setup_id, category_id)
);
CREATE INDEX planned_setup_category_category ON planned_setup_category (category_id);

ALTER TABLE curriculum_item ADD COLUMN setup_id INTEGER;
ALTER TABLE forecast_entry ADD COLUMN setup_id INTEGER;
ALTER TABLE plan_entry ADD COLUMN setup_id INTEGER;
ALTER TABLE plan_entry ADD COLUMN awaits TEXT CHECK (awaits IS NULL OR awaits IN ('homework', 'shorttest', 'test', 'project', 'onlinetest'));

CREATE TABLE course_planned (
  id INTEGER PRIMARY KEY,
  course_id INTEGER NOT NULL REFERENCES course (id) ON DELETE CASCADE,
  path TEXT CHECK (path IS NULL OR path <> ''),
  setup_id INTEGER,
  state TEXT NOT NULL CHECK (state IN ('created', 'skipped')),
  kind TEXT NOT NULL CHECK (kind IN ('homework', 'shorttest', 'test', 'project', 'onlinetest')),
  assessment_id INTEGER,
  test_id INTEGER,
  lineage INTEGER,
  confirmed_at TEXT,
  no_repository INTEGER NOT NULL DEFAULT 0 CHECK (no_repository IN (0, 1)),
  CHECK ((path IS NULL) <> (setup_id IS NULL)),
  CHECK (state = 'created' OR (assessment_id IS NULL AND test_id IS NULL)),
  UNIQUE (course_id, path),
  UNIQUE (course_id, setup_id)
);

-- The year: through `course_id` (course, class), as in 045.
CREATE TRIGGER course_planned_closed_year_insert BEFORE INSERT ON course_planned
WHEN EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = NEW.course_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER course_planned_closed_year_update BEFORE UPDATE ON course_planned
WHEN EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id IN (OLD.course_id, NEW.course_id) AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER course_planned_closed_year_delete BEFORE DELETE ON course_planned
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = OLD.course_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;

-- The work is gone: the course did nothing with the item any more.
CREATE TRIGGER course_planned_work_gone AFTER DELETE ON assessment
BEGIN DELETE FROM course_planned WHERE assessment_id = OLD.id; END;
CREATE TRIGGER course_planned_test_gone AFTER DELETE ON test
BEGIN DELETE FROM course_planned WHERE test_id = OLD.id; END;
