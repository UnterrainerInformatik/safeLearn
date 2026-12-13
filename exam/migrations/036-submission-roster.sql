-- The roster sync of the submission platform (`classroom50-roster-sync`,
-- design D3): which platform account belongs to which safeLearn student, and
-- each bound course's sync state.
--
--   platform_account    one row per linked account. `account_id` is the
--                       platform's immutable id (Classroom 50: the GitHub
--                       id), `login` its current name, refreshed when it
--                       changes. A link is a fact about a person, not about a
--                       course or a year: it has no path to `school_year`, no
--                       closed-year trigger, and the year change leaves it
--                       alone. An account and a student are each linked at
--                       most once per platform.
--   course_roster_sync  one row per course that was synced at least once.
--                       `first_applied_at` is set by the first sync a teacher
--                       applied; only from then on does the server sync the
--                       course by itself. `last_result` holds the counts of
--                       the last run (JSON), `waiting` how many lines wait for
--                       the teacher. It has the closed-year triggers
--                       010-year-change.sql asks of a table with a path to
--                       `school_year`, and is copied by nothing: a course
--                       built for a new year starts without a row, as its
--                       binding starts empty too.
--
-- Only adds tables, so every existing course reads as never synced.

CREATE TABLE platform_account (
  platform TEXT NOT NULL CHECK (platform <> ''),
  account_id TEXT NOT NULL CHECK (account_id <> ''),
  username TEXT NOT NULL REFERENCES student (username),
  login TEXT NOT NULL,
  linked_at TEXT NOT NULL,
  linked_by TEXT,
  linked_via TEXT NOT NULL CHECK (linked_via IN ('email', 'name', 'pick', 'invite', 'id')),
  PRIMARY KEY (platform, account_id),
  UNIQUE (platform, username)
);

CREATE TABLE course_roster_sync (
  course_id INTEGER PRIMARY KEY REFERENCES course (id) ON DELETE CASCADE,
  first_applied_at TEXT,
  last_run_at TEXT,
  last_run_kind TEXT CHECK (last_run_kind IN ('preview', 'manual', 'auto')),
  last_result TEXT CHECK (last_result IS NULL OR json_valid(last_result)),
  last_error TEXT,
  waiting INTEGER NOT NULL DEFAULT 0
);

-- course_roster_sync: its year through course_id (course)
CREATE TRIGGER course_roster_sync_closed_year_insert BEFORE INSERT ON course_roster_sync
WHEN EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = NEW.course_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER course_roster_sync_closed_year_update BEFORE UPDATE ON course_roster_sync
WHEN EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = OLD.course_id AND y.closed_at IS NOT NULL)
  OR EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = NEW.course_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER course_roster_sync_closed_year_delete BEFORE DELETE ON course_roster_sync
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = OLD.course_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
