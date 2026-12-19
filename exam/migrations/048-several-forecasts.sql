-- foreign_keys: off
-- Several named forecasts per curriculum, and a course chooses one
-- (`lesson-forecast`, several-lesson-plans design D1, D4).
--
--   forecast         a named forecast of a curriculum, with its own lessons a
--                    week (`per_week`); the name is unique within the
--                    curriculum, case ignored
--   forecast_lesson  now hangs off its forecast (`forecast_id`) instead of
--                    the curriculum; rebuilt, every lesson keeps its id, so
--                    `forecast_entry.lesson_id` stays valid
--   forecast_entry   `origin_id`: the entry a copy was made from, always the
--                    root of the chain (the source's `origin_id ?? id`); NULL
--                    for an original. `origin_id ?? id` is the entry's
--                    lineage key, which `plan_entry.forecast_entry_id` stores
--                    at take-over. No foreign key: the original may go while
--                    its copies stay, and its id is never reused.
--   course           `forecast_id`: the forecast the course chose, or NULL.
--                    No foreign key, like `curriculum_id` (045): a closed
--                    year's triggers would refuse `ON DELETE SET NULL`.
--
-- Every curriculum with at least one forecast lesson gets one forecast, named
-- after the curriculum, with the curriculum's lessons a week. A curriculum
-- without lessons gets none. Every course that showed its curriculum's
-- forecast (`course.forecast = 1`) points to that forecast, also in a closed
-- year: their trigger is lifted for that one statement and recreated as
-- before (as in 014), since nothing they show changes. Then `course.forecast`
-- and `curriculum.forecast_per_week` go.
--
-- No existing `plan_entry.forecast_entry_id` changes meaning: every entry has
-- `origin_id` NULL, so its lineage key is its id.

CREATE TABLE forecast (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  curriculum_id INTEGER NOT NULL REFERENCES curriculum (id) ON DELETE CASCADE,
  name TEXT NOT NULL COLLATE NOCASE CHECK (length(trim(name)) BETWEEN 1 AND 80),
  per_week INTEGER NOT NULL DEFAULT 3 CHECK (per_week BETWEEN 1 AND 10),
  UNIQUE (curriculum_id, name)
);
CREATE INDEX forecast_curriculum ON forecast (curriculum_id);

INSERT INTO forecast (curriculum_id, name, per_week)
  SELECT c.id, c.name, c.forecast_per_week FROM curriculum c
  WHERE EXISTS (SELECT 1 FROM forecast_lesson l WHERE l.curriculum_id = c.id)
  ORDER BY c.id;

CREATE TABLE new_forecast_lesson (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  forecast_id INTEGER NOT NULL REFERENCES forecast (id) ON DELETE CASCADE,
  semester INTEGER NOT NULL CHECK (semester IN (1, 2)),
  position INTEGER NOT NULL CHECK (position >= 0)
);
INSERT INTO new_forecast_lesson (id, forecast_id, semester, position)
  SELECT l.id, f.id, l.semester, l.position FROM forecast_lesson l JOIN forecast f ON f.curriculum_id = l.curriculum_id;
-- AUTOINCREMENT: a lesson's id is never reused, also after the rebuild; the
-- new table takes over the old one's counter before the old one goes.
INSERT INTO sqlite_sequence (name, seq) SELECT 'new_forecast_lesson', 0
  WHERE NOT EXISTS (SELECT 1 FROM sqlite_sequence WHERE name = 'new_forecast_lesson');
UPDATE sqlite_sequence SET seq = MAX(seq, COALESCE((SELECT seq FROM sqlite_sequence WHERE name = 'forecast_lesson'), 0))
  WHERE name = 'new_forecast_lesson';
DROP TABLE forecast_lesson;
ALTER TABLE new_forecast_lesson RENAME TO forecast_lesson;
CREATE INDEX forecast_lesson_forecast ON forecast_lesson (forecast_id, semester, position);

ALTER TABLE forecast_entry ADD COLUMN origin_id INTEGER;

ALTER TABLE course ADD COLUMN forecast_id INTEGER;
DROP TRIGGER course_closed_year_update;
UPDATE course SET forecast_id = (SELECT f.id FROM forecast f WHERE f.curriculum_id = course.curriculum_id)
  WHERE forecast = 1;
CREATE TRIGGER course_closed_year_update BEFORE UPDATE ON course
WHEN EXISTS (SELECT 1 FROM class c JOIN school_year y ON y.id = c.school_year_id WHERE c.id = OLD.class_id AND y.closed_at IS NOT NULL)
  OR EXISTS (SELECT 1 FROM class c JOIN school_year y ON y.id = c.school_year_id WHERE c.id = NEW.class_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;

ALTER TABLE course DROP COLUMN forecast;
ALTER TABLE curriculum DROP COLUMN forecast_per_week;
