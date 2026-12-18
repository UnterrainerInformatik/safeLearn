-- Time off of the school, a class or a course (`school-calendar`,
-- school-calendar design D1): one row per entry, a range of whole days or a
-- range of periods on one day, on which no lessons take place.
--
--   school_year_id  the year the entry belongs to, always set
--   class_id        set for an entry of that class; NULL otherwise
--   course_id       set for an entry of that course; NULL otherwise. Both
--                   NULL: the school's. Never both set
--   from_date, to_date
--                   ISO dates within the year, from_date <= to_date
--   from_period, to_period
--                   NULL, NULL for whole days. Set only on a single date;
--                   either may be NULL for "from the first" and "to the last"
--                   period, so a whole day does not depend on SCHOOL_PERIODS
--   kind            holiday (a public holiday), vacation (school holidays),
--                   free (everything entered by hand)
--   code            the rule of `exam/holidays.js` that made a filled-in entry
--                   (`christmas-break`); NULL otherwise. Selects the name
--   label           the name a person gave, 1 to 60 characters, or NULL
--
-- `school_year.region` is the federal state the holidays are filled in for,
-- NULL until somebody chooses it.
--
-- Only adds: no existing row changes and no year is filled. The table gets
-- the closed-year triggers of 010-year-change.sql, through school_year_id.

ALTER TABLE school_year ADD COLUMN region TEXT
  CHECK (region IS NULL OR region IN ('burgenland', 'carinthia', 'lower-austria', 'upper-austria', 'salzburg', 'styria', 'tyrol', 'vorarlberg', 'vienna'));

-- A closed year keeps its federal state as well: 010's trigger, with region.
DROP TRIGGER school_year_closed_update;
CREATE TRIGGER school_year_closed_update BEFORE UPDATE ON school_year
WHEN OLD.closed_at IS NOT NULL
  AND (NEW.id IS NOT OLD.id OR NEW.name IS NOT OLD.name OR NEW.starts_on IS NOT OLD.starts_on
    OR NEW.summer_starts_on IS NOT OLD.summer_starts_on OR NEW.ends_on IS NOT OLD.ends_on
    OR NEW.closed_at IS NOT OLD.closed_at OR NEW.region IS NOT OLD.region)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;

CREATE TABLE time_off (
  id INTEGER PRIMARY KEY,
  school_year_id INTEGER NOT NULL REFERENCES school_year (id) ON DELETE CASCADE,
  class_id INTEGER REFERENCES class (id) ON DELETE CASCADE,
  course_id INTEGER REFERENCES course (id) ON DELETE CASCADE,
  from_date TEXT NOT NULL,
  to_date TEXT NOT NULL,
  from_period INTEGER CHECK (from_period IS NULL OR from_period >= 0),
  to_period INTEGER CHECK (to_period IS NULL OR to_period >= 0),
  kind TEXT NOT NULL CHECK (kind IN ('holiday', 'vacation', 'free')),
  code TEXT CHECK (code IS NULL OR length(code) BETWEEN 1 AND 40),
  label TEXT CHECK (label IS NULL OR length(label) BETWEEN 1 AND 60),
  CHECK (class_id IS NULL OR course_id IS NULL),
  CHECK (from_date <= to_date),
  CHECK ((from_period IS NULL AND to_period IS NULL) OR from_date = to_date),
  CHECK (from_period IS NULL OR to_period IS NULL OR from_period <= to_period)
);
CREATE INDEX time_off_school_year ON time_off (school_year_id);
CREATE INDEX time_off_class ON time_off (class_id);
CREATE INDEX time_off_course ON time_off (course_id);

-- The year: through school_year_id.
CREATE TRIGGER time_off_closed_year_insert BEFORE INSERT ON time_off
WHEN EXISTS (SELECT 1 FROM school_year y WHERE y.id = NEW.school_year_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER time_off_closed_year_update BEFORE UPDATE ON time_off
WHEN EXISTS (SELECT 1 FROM school_year y WHERE y.id IN (OLD.school_year_id, NEW.school_year_id) AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER time_off_closed_year_delete BEFORE DELETE ON time_off
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM school_year y WHERE y.id = OLD.school_year_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
