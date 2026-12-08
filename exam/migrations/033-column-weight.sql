-- A column's weight within its category (`gradebook`, column-weight design
-- D1): a whole percentage from 0 to 200, 100 unless a teacher changes it. A
-- hand-entered column and an offline test's column read it from `assessment`,
-- an online test's column from `test`; `test.weight` of an offline test stays
-- unused, its column is the `assessment`. Every column that exists now weighs
-- 100 %, so no proposal changes.
ALTER TABLE assessment ADD COLUMN weight INTEGER NOT NULL DEFAULT 100 CHECK (weight BETWEEN 0 AND 200);
ALTER TABLE test ADD COLUMN weight INTEGER NOT NULL DEFAULT 100 CHECK (weight BETWEEN 0 AND 200);
