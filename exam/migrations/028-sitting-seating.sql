-- A sitting's own seating arrangement (`seating-plan`,
-- seating-groups-and-sitting-arrangement design D1): copy-on-write seats per
-- sitting, on the benches of the class's plan.
--
--   sitting_seating  a row means the sitting has its own seats; without one
--                    it follows the seats of its class's plan. Goes with the
--                    sitting, and with the class's plan: a plan created again
--                    later starts every sitting from the class's seats.
--   sitting_seat     a student on a bench of the class's plan for this
--                    sitting, `side` 0 left and 1 right. The benches are
--                    shared, so a bench moved in the class's plan moves here
--                    with its students, and a removed one takes its seats
--                    here with it. A seat of a student who left is ignored on
--                    read, as in the class's plan.
--
-- The arrangement is part of the year's record of the sitting's class, so
-- both tables get the closed-year triggers of 010-year-change.sql, the year
-- taken through the sitting (sitting → test → course → class). Only adds;
-- every existing sitting starts without its own seats.

CREATE TABLE sitting_seating (
  sitting_id INTEGER PRIMARY KEY REFERENCES sitting (id) ON DELETE CASCADE,
  class_id INTEGER NOT NULL REFERENCES seating_plan (class_id) ON DELETE CASCADE,
  created_at TEXT NOT NULL
);
CREATE INDEX sitting_seating_class ON sitting_seating (class_id);

CREATE TABLE sitting_seat (
  sitting_id INTEGER NOT NULL REFERENCES sitting_seating (sitting_id) ON DELETE CASCADE,
  username TEXT NOT NULL REFERENCES student (username),
  bench_id INTEGER NOT NULL REFERENCES seating_bench (id) ON DELETE CASCADE,
  side INTEGER NOT NULL CHECK (side IN (0, 1)),
  PRIMARY KEY (sitting_id, username),
  UNIQUE (sitting_id, bench_id, side)
);
-- The retention purge deletes by student; a removed bench by bench.
CREATE INDEX sitting_seat_username ON sitting_seat (username);
CREATE INDEX sitting_seat_bench ON sitting_seat (bench_id);

-- The year of each: through `sitting_id` (sitting → test → course → class).
CREATE TRIGGER sitting_seating_closed_year_insert BEFORE INSERT ON sitting_seating
WHEN EXISTS (SELECT 1 FROM sitting s JOIN test t ON t.id = s.test_id JOIN course k ON k.id = t.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE s.id = NEW.sitting_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER sitting_seating_closed_year_update BEFORE UPDATE ON sitting_seating
WHEN EXISTS (SELECT 1 FROM sitting s JOIN test t ON t.id = s.test_id JOIN course k ON k.id = t.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE s.id = OLD.sitting_id AND y.closed_at IS NOT NULL)
  OR EXISTS (SELECT 1 FROM sitting s JOIN test t ON t.id = s.test_id JOIN course k ON k.id = t.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE s.id = NEW.sitting_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER sitting_seating_closed_year_delete BEFORE DELETE ON sitting_seating
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM sitting s JOIN test t ON t.id = s.test_id JOIN course k ON k.id = t.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE s.id = OLD.sitting_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;

CREATE TRIGGER sitting_seat_closed_year_insert BEFORE INSERT ON sitting_seat
WHEN EXISTS (SELECT 1 FROM sitting s JOIN test t ON t.id = s.test_id JOIN course k ON k.id = t.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE s.id = NEW.sitting_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER sitting_seat_closed_year_update BEFORE UPDATE ON sitting_seat
WHEN EXISTS (SELECT 1 FROM sitting s JOIN test t ON t.id = s.test_id JOIN course k ON k.id = t.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE s.id = OLD.sitting_id AND y.closed_at IS NOT NULL)
  OR EXISTS (SELECT 1 FROM sitting s JOIN test t ON t.id = s.test_id JOIN course k ON k.id = t.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE s.id = NEW.sitting_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER sitting_seat_closed_year_delete BEFORE DELETE ON sitting_seat
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM sitting s JOIN test t ON t.id = s.test_id JOIN course k ON k.id = t.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE s.id = OLD.sitting_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
