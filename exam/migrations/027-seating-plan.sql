-- The seating plan of a class (`seating-plan`, live-view-and-seating-plan
-- design D7): at most one per class, shared by every teacher who sees the
-- class. A row in `seating_plan` means the class has one.
--
--   seating_plan   one row per class with a plan; goes with its class
--   seating_bench  a bench of two seats on the 12 × 9 grid; `x` is its left
--                  cell (it covers `x` and `x + 1`), `y` its row, 0 at the
--                  front. Overlap cannot be a constraint; `exam/seating.js`
--                  checks it inside the transaction of each move.
--   seating_seat   a student on a bench, `side` 0 left and 1 right. A seat
--                  of a student whose roster entry is marked as left is
--                  ignored on read and freed when another takes it.
--
-- The plan is part of the year's record of its class, so all three tables get
-- the closed-year triggers of 010-year-change.sql. Only adds; nothing is
-- rebuilt, and every class starts without a plan.

CREATE TABLE seating_plan (
  class_id INTEGER PRIMARY KEY REFERENCES class (id) ON DELETE CASCADE,
  created_at TEXT NOT NULL
);

CREATE TABLE seating_bench (
  id INTEGER PRIMARY KEY,
  class_id INTEGER NOT NULL REFERENCES seating_plan (class_id) ON DELETE CASCADE,
  x INTEGER NOT NULL CHECK (x BETWEEN 0 AND 10),
  y INTEGER NOT NULL CHECK (y BETWEEN 0 AND 8)
);
CREATE INDEX seating_bench_class ON seating_bench (class_id);

CREATE TABLE seating_seat (
  class_id INTEGER NOT NULL REFERENCES seating_plan (class_id) ON DELETE CASCADE,
  username TEXT NOT NULL REFERENCES student (username),
  bench_id INTEGER NOT NULL REFERENCES seating_bench (id) ON DELETE CASCADE,
  side INTEGER NOT NULL CHECK (side IN (0, 1)),
  PRIMARY KEY (class_id, username),
  UNIQUE (bench_id, side)
);
-- The retention purge deletes by student.
CREATE INDEX seating_seat_username ON seating_seat (username);

-- The year of each: through `class_id` (class).
CREATE TRIGGER seating_plan_closed_year_insert BEFORE INSERT ON seating_plan
WHEN EXISTS (SELECT 1 FROM class c JOIN school_year y ON y.id = c.school_year_id WHERE c.id = NEW.class_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER seating_plan_closed_year_update BEFORE UPDATE ON seating_plan
WHEN EXISTS (SELECT 1 FROM class c JOIN school_year y ON y.id = c.school_year_id WHERE c.id IN (OLD.class_id, NEW.class_id) AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER seating_plan_closed_year_delete BEFORE DELETE ON seating_plan
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM class c JOIN school_year y ON y.id = c.school_year_id WHERE c.id = OLD.class_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;

CREATE TRIGGER seating_bench_closed_year_insert BEFORE INSERT ON seating_bench
WHEN EXISTS (SELECT 1 FROM class c JOIN school_year y ON y.id = c.school_year_id WHERE c.id = NEW.class_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER seating_bench_closed_year_update BEFORE UPDATE ON seating_bench
WHEN EXISTS (SELECT 1 FROM class c JOIN school_year y ON y.id = c.school_year_id WHERE c.id IN (OLD.class_id, NEW.class_id) AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER seating_bench_closed_year_delete BEFORE DELETE ON seating_bench
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM class c JOIN school_year y ON y.id = c.school_year_id WHERE c.id = OLD.class_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;

CREATE TRIGGER seating_seat_closed_year_insert BEFORE INSERT ON seating_seat
WHEN EXISTS (SELECT 1 FROM class c JOIN school_year y ON y.id = c.school_year_id WHERE c.id = NEW.class_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER seating_seat_closed_year_update BEFORE UPDATE ON seating_seat
WHEN EXISTS (SELECT 1 FROM class c JOIN school_year y ON y.id = c.school_year_id WHERE c.id IN (OLD.class_id, NEW.class_id) AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER seating_seat_closed_year_delete BEFORE DELETE ON seating_seat
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM class c JOIN school_year y ON y.id = c.school_year_id WHERE c.id = OLD.class_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
