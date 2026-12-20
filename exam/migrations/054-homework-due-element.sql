-- A planned homework's due element in a lesson plan, and the homework that
-- follows it (`lesson-forecast`, `homework-handout`,
-- homework-due-element-and-matching design D1, D3).
--
--   forecast_entry.role      NULL for a page or a text as before; 'due' for
--                            the due element of the planned homework whose
--                            HW page `path` names. A due entry keeps that
--                            path, so the CHECK on path or text holds and the
--                            references page still sees the path; every
--                            reader that treats a path as a page skips it.
--   assessment.due_entry_id  the lineage key (`origin_id ?? id`) of the due
--                            element a homework taken over from a lesson plan
--                            follows while `due_follows = 1`, NULL otherwise.
--                            No foreign key, like `plan_entry.forecast_entry_id`.
--
-- Both columns are new and NULL: existing rows behave as before. Adding a
-- column fires no trigger, so the closed-year trigger stays as it is.

ALTER TABLE forecast_entry ADD COLUMN role TEXT CHECK (role IS NULL OR role = 'due');

ALTER TABLE assessment ADD COLUMN due_entry_id INTEGER;
