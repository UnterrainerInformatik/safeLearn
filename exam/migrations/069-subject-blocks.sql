-- Blocks outside the school's standard, and the choice of blocks of a line
-- (`subject-blocks`, subject-blocks design 1 to 3).
--
--   curriculum_block.offered  1 for a block the school does not teach: it
--                             stands at the side until a line or a class
--                             takes it. Its grade and semester are the place
--                             it is meant for.
--   line_block_left           a block of the school's standard a line leaves
--                             out
--
-- A line takes an offered block by a row of `line_block`: for an offered block
-- the row says "this line teaches it", also in the place the block is meant
-- for. So the rule "a place that equals the school's is not stored" holds for
-- the blocks of the school's standard alone from now on.
--
-- No row is written or changed: every block there is stands in the school's
-- standard, and every line and class teaches what it taught before.

ALTER TABLE curriculum_block ADD COLUMN offered INTEGER NOT NULL DEFAULT 0 CHECK (offered IN (0, 1));

CREATE TABLE line_block_left (
  line_id INTEGER NOT NULL REFERENCES line (id) ON DELETE CASCADE,
  block_id INTEGER NOT NULL REFERENCES curriculum_block (id) ON DELETE CASCADE,
  by TEXT,
  at TEXT NOT NULL,
  PRIMARY KEY (line_id, block_id)
);
CREATE INDEX line_block_left_block ON line_block_left (block_id);
CREATE TRIGGER line_block_left_of_the_standard BEFORE INSERT ON line_block_left
WHEN EXISTS (SELECT 1 FROM curriculum_block WHERE id = NEW.block_id AND offered = 1)
BEGIN SELECT RAISE(ABORT, 'exam: an offered block left out'); END;
CREATE TRIGGER line_block_left_of_the_curriculum BEFORE INSERT ON line_block_left
WHEN NOT EXISTS (SELECT 1 FROM line l JOIN curriculum_block b ON b.curriculum_id = l.curriculum_id WHERE l.id = NEW.line_id AND b.id = NEW.block_id)
BEGIN SELECT RAISE(ABORT, 'exam: a block of another curriculum'); END;

-- A place that is the school's is refused for a block of the school's
-- standard alone.
DROP TRIGGER line_block_same_as_school_insert;
DROP TRIGGER line_block_same_as_school_update;
CREATE TRIGGER line_block_same_as_school_insert BEFORE INSERT ON line_block
WHEN EXISTS (SELECT 1 FROM curriculum_block WHERE id = NEW.block_id AND grade = NEW.grade AND semester = NEW.semester AND offered = 0)
BEGIN SELECT RAISE(ABORT, 'exam: a line''s place that is the school''s'); END;
CREATE TRIGGER line_block_same_as_school_update BEFORE UPDATE OF block_id, grade, semester ON line_block
WHEN EXISTS (SELECT 1 FROM curriculum_block WHERE id = NEW.block_id AND grade = NEW.grade AND semester = NEW.semester AND offered = 0)
BEGIN SELECT RAISE(ABORT, 'exam: a line''s place that is the school''s'); END;

-- The school moving a block onto a line's place takes the row away: not for
-- an offered block, whose row says that the line takes it.
DROP TRIGGER line_block_school_moved_there;
CREATE TRIGGER line_block_school_moved_there AFTER UPDATE OF grade, semester ON curriculum_block
WHEN NEW.offered = 0
BEGIN DELETE FROM line_block WHERE block_id = NEW.id AND grade = NEW.grade AND semester = NEW.semester; END;

-- Into the school's standard: a line that took the block where it is meant
-- for holds no place of its own any more; the other rows stay as departures.
CREATE TRIGGER curriculum_block_into_the_standard AFTER UPDATE OF offered ON curriculum_block
WHEN OLD.offered = 1 AND NEW.offered = 0
BEGIN DELETE FROM line_block WHERE block_id = NEW.id AND grade = NEW.grade AND semester = NEW.semester; END;

-- Out of the school's standard: what was stored as left out is dropped. The
-- rows of `line_block` stay and mean "taken" from now on.
CREATE TRIGGER curriculum_block_out_of_the_standard AFTER UPDATE OF offered ON curriculum_block
WHEN OLD.offered = 0 AND NEW.offered = 1
BEGIN DELETE FROM line_block_left WHERE block_id = NEW.id; END;
