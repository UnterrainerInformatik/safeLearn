-- Events of the school, a class or a course (`calendar-events`,
-- calendar-events design D1): one row per entry, a range of whole days that
-- matters for planning but cancels no lesson. Kept apart from time_off, whose
-- every reader means "no lesson".
--
--   school_year_id  the year the event belongs to, always set
--   class_id        set for an event of that class; NULL otherwise
--   course_id       set for an event of that course; NULL otherwise. Both
--                   NULL: the school's. Never both set
--   from_date, to_date
--                   ISO dates within the year, from_date <= to_date. Whole
--                   days only: an event carries no periods and no times
--   kind            matura-written, matura-oral, grade-deadline (a single
--                   date), other
--   label           the name a person gave, 1 to 60 characters, or NULL
--
-- Only adds: no existing row changes. The table gets the closed-year
-- triggers of 044-time-off.sql, through school_year_id.

CREATE TABLE calendar_event (
  id INTEGER PRIMARY KEY,
  school_year_id INTEGER NOT NULL REFERENCES school_year (id) ON DELETE CASCADE,
  class_id INTEGER REFERENCES class (id) ON DELETE CASCADE,
  course_id INTEGER REFERENCES course (id) ON DELETE CASCADE,
  from_date TEXT NOT NULL,
  to_date TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('matura-written', 'matura-oral', 'grade-deadline', 'other')),
  label TEXT CHECK (label IS NULL OR length(label) BETWEEN 1 AND 60),
  CHECK (class_id IS NULL OR course_id IS NULL),
  CHECK (from_date <= to_date),
  CHECK (kind <> 'grade-deadline' OR from_date = to_date)
);
CREATE INDEX calendar_event_school_year ON calendar_event (school_year_id);
CREATE INDEX calendar_event_class ON calendar_event (class_id);
CREATE INDEX calendar_event_course ON calendar_event (course_id);

-- The year: through school_year_id.
CREATE TRIGGER calendar_event_closed_year_insert BEFORE INSERT ON calendar_event
WHEN EXISTS (SELECT 1 FROM school_year y WHERE y.id = NEW.school_year_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER calendar_event_closed_year_update BEFORE UPDATE ON calendar_event
WHEN EXISTS (SELECT 1 FROM school_year y WHERE y.id IN (OLD.school_year_id, NEW.school_year_id) AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER calendar_event_closed_year_delete BEFORE DELETE ON calendar_event
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM school_year y WHERE y.id = OLD.school_year_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
