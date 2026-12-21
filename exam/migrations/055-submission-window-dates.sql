-- The submission window of a homework or project follows its dates
-- (`submission-platform`, submission-window-by-dates design D2, D7).
--
--   submission_assignment.opened_for_date  the hand-out day the server opened
--                            the assignment for; the sweep opens once per
--                            hand-out day, and only after a server close.
--                            NULL while the server never opened it so.
--   submission_window_rewrite  one row while the one-time rewrite of the
--                            windows after this migration is still due; the
--                            first sweep applies it and empties the table.
--
-- Every created homework and project assignment of an open school year is
-- marked out of date, so the next flush writes its new due date (the day
-- before the column's date). The closed-year triggers of 038 refuse an update
-- in a closed year, so those rows are left out by the WHERE.

ALTER TABLE submission_assignment ADD COLUMN opened_for_date TEXT;

CREATE TABLE submission_window_rewrite (
  id INTEGER PRIMARY KEY CHECK (id = 1)
);
INSERT INTO submission_window_rewrite (id) VALUES (1);

UPDATE submission_assignment SET state = 'stale', error = NULL, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE state = 'created'
  AND assessment_id IN (
    SELECT a.id FROM assessment a
    JOIN course k ON k.id = a.course_id
    JOIN class c ON c.id = k.class_id
    JOIN school_year y ON y.id = c.school_year_id
    WHERE a.kind IN ('homework', 'project') AND y.closed_at IS NULL
  );
