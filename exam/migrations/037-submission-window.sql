-- The submission window of a column's assignment (`submission-close`, design
-- D2, D4): whether students can still newly accept it.
--
--   closed           1 while the assignment is closed to new accepts.
--   closed_at        when the window last changed (since when it is open or
--                    closed); null while it never changed.
--   closed_by        who changed it last: 'auto' for the server (a project's
--                    end or start, a passed or moved date) or the teacher's
--                    username for the switch.
--   closed_for_date  the column date the server closed it for after that
--                    date passed, or the date a teacher's switch was used
--                    after; the sweep closes once per date, so a teacher's
--                    reopening stays open until the date changes.
--   window_dirty     1 while the window safeLearn holds has not been written
--                    to the platform yet.
--
-- Only adds columns with defaults, so every existing assignment reads as open
-- and written. The closed-year triggers of 035-submission-platform.sql fire on
-- every UPDATE of submission_assignment, so they cover these columns too.

ALTER TABLE submission_assignment ADD COLUMN closed INTEGER NOT NULL DEFAULT 0 CHECK (closed IN (0, 1));
ALTER TABLE submission_assignment ADD COLUMN closed_at TEXT;
ALTER TABLE submission_assignment ADD COLUMN closed_by TEXT CHECK (closed_by IS NULL OR closed_by <> '');
ALTER TABLE submission_assignment ADD COLUMN closed_for_date TEXT;
ALTER TABLE submission_assignment ADD COLUMN window_dirty INTEGER NOT NULL DEFAULT 0 CHECK (window_dirty IN (0, 1));
