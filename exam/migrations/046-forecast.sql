-- The forecast of a curriculum (`lesson-forecast`, lesson-forecast design D1).
--
--   forecast_lesson  a lesson of the forecast of the first or second semester,
--                    in its order `position`; without entries it is a lesson
--                    kept free
--   forecast_entry   an entry of a forecast lesson, in its order: a page
--                    (`path`, with its note in `text`) or a text (`text`
--                    alone); `item_id` names the curriculum item it was made
--                    from
--
-- A forecast belongs to its curriculum and, like it, to no school year: no
-- closed-year triggers. `curriculum.forecast_per_week` is how many lessons a
-- teaching week of the forecast has when it is laid out for reading.
--
-- `course.forecast` says whether a course shows the forecast behind its plan;
-- it is not copied into the next year. `plan_entry.forecast_entry_id` names
-- the forecast entry a plan entry was taken over from. It carries no foreign
-- key, as `plan_entry.item_id` does not (045): `ON DELETE SET NULL` would
-- update the entries of closed years, which their triggers refuse, and so a
-- forecast a closed year had taken over from could never be replaced. The ids
-- of forecast entries are never reused (AUTOINCREMENT), so an id that names
-- nothing any more never names another entry.
--
-- Only adds: every course starts with the forecast off, every curriculum
-- without one.

CREATE TABLE forecast_lesson (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  curriculum_id INTEGER NOT NULL REFERENCES curriculum (id) ON DELETE CASCADE,
  semester INTEGER NOT NULL CHECK (semester IN (1, 2)),
  position INTEGER NOT NULL CHECK (position >= 0)
);
CREATE INDEX forecast_lesson_curriculum ON forecast_lesson (curriculum_id, semester, position);

CREATE TABLE forecast_entry (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lesson_id INTEGER NOT NULL REFERENCES forecast_lesson (id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position >= 0),
  path TEXT CHECK (path IS NULL OR path <> ''),
  text TEXT CHECK (text IS NULL OR length(text) BETWEEN 1 AND 200),
  item_id INTEGER REFERENCES curriculum_item (id) ON DELETE SET NULL,
  CHECK (path IS NOT NULL OR text IS NOT NULL)
);
CREATE INDEX forecast_entry_lesson ON forecast_entry (lesson_id, position);
-- The references page looks for stored paths that no longer resolve.
CREATE INDEX forecast_entry_path ON forecast_entry (path);

ALTER TABLE curriculum ADD COLUMN forecast_per_week INTEGER NOT NULL DEFAULT 3 CHECK (forecast_per_week BETWEEN 1 AND 10);
ALTER TABLE course ADD COLUMN forecast INTEGER NOT NULL DEFAULT 0 CHECK (forecast IN (0, 1));
ALTER TABLE plan_entry ADD COLUMN forecast_entry_id INTEGER;
CREATE INDEX plan_entry_forecast ON plan_entry (forecast_entry_id);
