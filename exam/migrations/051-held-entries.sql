-- report: SELECT CASE WHEN COUNT(*) > 0 THEN COUNT(*) || ' held lesson mark(s) without a page or text entry dropped' END FROM plan_held h WHERE NOT EXISTS (SELECT 1 FROM plan_entry e WHERE e.course_id = h.course_id AND e.date = h.date AND e.period = h.period AND e.task_role IS NULL)
-- Held is a mark of an entry, not of a lesson (`lesson-plan`, held-entries
-- design D1), and an entry reached part-way records how far the class got.
--
--   plan_entry.held_by         the username who marked the entry as held,
--                              NULL while it is not held
--   plan_entry.held_at         when it was marked
--   plan_entry.reached_to      "up to": how far the class got in the entry
--   plan_entry.continued_from  "from": where its continuation goes on
--
-- A task brick is never held and carries neither text; `exam/plan.js` keeps
-- that. Every mark of `plan_held` is copied onto the page and text entries of
-- its course, date and period, with its username and time; a mark without
-- such entries has nothing to carry it and goes (the `report` line above
-- counts them). Then `plan_held` goes, its triggers with it.
--
-- The copy updates rows of closed years too: as 049 did, the closed-year
-- triggers of `plan_entry` are dropped around it and created again unchanged.

ALTER TABLE plan_entry ADD COLUMN held_by TEXT CHECK (held_by IS NULL OR length(held_by) BETWEEN 1 AND 256);
ALTER TABLE plan_entry ADD COLUMN held_at TEXT;
ALTER TABLE plan_entry ADD COLUMN reached_to TEXT CHECK (reached_to IS NULL OR length(reached_to) BETWEEN 1 AND 100);
ALTER TABLE plan_entry ADD COLUMN continued_from TEXT CHECK (continued_from IS NULL OR length(continued_from) BETWEEN 1 AND 100);

DROP TRIGGER plan_entry_closed_year_insert;
DROP TRIGGER plan_entry_closed_year_update;
DROP TRIGGER plan_entry_closed_year_delete;

UPDATE plan_entry
SET
  held_by = (SELECT h.username FROM plan_held h WHERE h.course_id = plan_entry.course_id AND h.date = plan_entry.date AND h.period = plan_entry.period),
  held_at = (SELECT h.marked_at FROM plan_held h WHERE h.course_id = plan_entry.course_id AND h.date = plan_entry.date AND h.period = plan_entry.period)
WHERE task_role IS NULL
  AND period IS NOT NULL
  AND EXISTS (SELECT 1 FROM plan_held h WHERE h.course_id = plan_entry.course_id AND h.date = plan_entry.date AND h.period = plan_entry.period);

DROP TABLE plan_held;

-- The year: through `course_id` (course, class), as in 045 and 049.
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
