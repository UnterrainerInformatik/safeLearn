-- report: SELECT CASE WHEN COUNT(*) > 0 THEN COUNT(*) || ' choice(s) of a line carried over, each holding from the start' END FROM class_line
-- A class's line holds from a day (`line-takeover`, line-takeover design 1, 2).
--
--   class_line.from_date   the day a class's choice of a line holds from, in
--                          the key: '' for "from the start", else an ISO
--                          day. A stretch runs from its day to the day before
--                          the next row's; the last one is open. ISO days
--                          sort as text, and '' sorts before every day.
--   line.closed_at         for a class's copy that is the line of a stretch
--                          that ended: the moment it was closed. Nothing
--                          writes into such a line any more.
--
-- A class can hold more than one copy of a line in a curriculum from now on,
-- one per stretch, so the unique index `line_class` becomes a plain one: "the
-- class's copy" is found through `class_line` for a day, never by class and
-- curriculum alone.
--
-- No stored data changes: every choice there is holds from the start.

CREATE TABLE class_line_new (
  letters TEXT NOT NULL CHECK (length(letters) BETWEEN 1 AND 31),
  entry INTEGER NOT NULL,
  curriculum_id INTEGER NOT NULL REFERENCES curriculum (id) ON DELETE CASCADE,
  from_date TEXT NOT NULL DEFAULT '' CHECK (from_date = '' OR from_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  line_id INTEGER NOT NULL REFERENCES line (id) ON DELETE CASCADE,
  by TEXT,
  at TEXT NOT NULL,
  PRIMARY KEY (letters, entry, curriculum_id, from_date)
);
INSERT INTO class_line_new (letters, entry, curriculum_id, from_date, line_id, by, at)
  SELECT letters, entry, curriculum_id, '', line_id, by, at FROM class_line;
DROP TABLE class_line;
ALTER TABLE class_line_new RENAME TO class_line;
CREATE INDEX class_line_line ON class_line (line_id);
CREATE TRIGGER class_line_of_the_class_insert BEFORE INSERT ON class_line
WHEN NOT EXISTS (SELECT 1 FROM line WHERE id = NEW.line_id AND curriculum_id = NEW.curriculum_id AND (name IS NOT NULL OR (class_letters = NEW.letters AND class_entry = NEW.entry)))
BEGIN SELECT RAISE(ABORT, 'exam: a line of another curriculum or class'); END;
CREATE TRIGGER class_line_of_the_class_update BEFORE UPDATE ON class_line
WHEN NOT EXISTS (SELECT 1 FROM line WHERE id = NEW.line_id AND curriculum_id = NEW.curriculum_id AND (name IS NOT NULL OR (class_letters = NEW.letters AND class_entry = NEW.entry)))
BEGIN SELECT RAISE(ABORT, 'exam: a line of another curriculum or class'); END;

DROP INDEX line_class;
CREATE INDEX line_class ON line (curriculum_id, class_letters, class_entry) WHERE class_letters IS NOT NULL;

ALTER TABLE line ADD COLUMN closed_at TEXT;
