-- foreign_keys: off
-- The hand-out and due bricks of a course's homework and projects as stored
-- entries of its lesson log (`lesson-log-tasks`, lesson-log-tasks design D1).
--
--   plan_entry.task_id      the `assessment` id of the homework or project the
--                           brick belongs to. No foreign key, like `item_id`
--                           (045): a closed year's triggers would refuse
--                           `ON DELETE SET NULL`, and `exam/plan.js` removes a
--                           brick whose task is gone when it reconciles.
--   plan_entry.task_role    `handout` or `due`
--   plan_entry.task_anchor  the date the brick was placed from: the hand-out
--                           day or the due date at that moment. A brick moved
--                           by hand keeps it; when the task's date differs from
--                           it, the brick is placed anew (design D2).
--
-- A task row has neither `path` nor `text` and always a period; the content
-- CHECK is relaxed for it, which SQLite only allows by rebuilding the table.
-- Every row keeps its id; the indexes and the closed-year triggers of 045 are
-- created again as they were. Existing data holds no task row: the first read
-- of each course of an open year places them.

CREATE TABLE new_plan_entry (
  id INTEGER PRIMARY KEY,
  course_id INTEGER NOT NULL REFERENCES course (id) ON DELETE CASCADE,
  date TEXT NOT NULL CHECK (date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  period INTEGER CHECK (period IS NULL OR period >= 0),
  position INTEGER NOT NULL CHECK (position >= 0),
  path TEXT CHECK (path IS NULL OR path <> ''),
  text TEXT CHECK (text IS NULL OR length(text) BETWEEN 1 AND 200),
  item_id INTEGER,
  continued INTEGER NOT NULL DEFAULT 0 CHECK (continued IN (0, 1)),
  forecast_entry_id INTEGER,
  task_id INTEGER,
  task_role TEXT CHECK (task_role IS NULL OR task_role IN ('handout', 'due')),
  task_anchor TEXT CHECK (task_anchor IS NULL OR task_anchor GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  CHECK (path IS NOT NULL OR text IS NOT NULL OR task_id IS NOT NULL),
  CHECK (period IS NOT NULL OR path IS NULL),
  CHECK ((task_id IS NULL) = (task_role IS NULL) AND (task_id IS NULL) = (task_anchor IS NULL)),
  CHECK (task_id IS NULL OR (period IS NOT NULL AND path IS NULL AND text IS NULL AND continued = 0))
);
INSERT INTO new_plan_entry (id, course_id, date, period, position, path, text, item_id, continued, forecast_entry_id)
  SELECT id, course_id, date, period, position, path, text, item_id, continued, forecast_entry_id FROM plan_entry;
DROP TABLE plan_entry;
ALTER TABLE new_plan_entry RENAME TO plan_entry;

CREATE INDEX plan_entry_course ON plan_entry (course_id, date, period, position);
CREATE INDEX plan_entry_path ON plan_entry (path);
CREATE INDEX plan_entry_item ON plan_entry (item_id);
CREATE INDEX plan_entry_forecast ON plan_entry (forecast_entry_id);
CREATE UNIQUE INDEX plan_entry_task ON plan_entry (task_id, task_role) WHERE task_id IS NOT NULL;

-- The year: through `course_id` (course, class), as in 045.
CREATE TRIGGER plan_entry_closed_year_insert BEFORE INSERT ON plan_entry
WHEN EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = NEW.course_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER plan_entry_closed_year_update BEFORE UPDATE ON plan_entry
WHEN EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id IN (OLD.course_id, NEW.course_id) AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER plan_entry_closed_year_delete BEFORE DELETE ON plan_entry
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = OLD.course_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
