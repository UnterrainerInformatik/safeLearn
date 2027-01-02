-- Offers among the pages of a block, and what a line uses of them
-- (`block-page-offers`, block-page-offers design 1 to 3).
--
--   curriculum_item.offered  1 for a page or an online test that is an offer
--                            in its block: it counts for a course only once
--                            the course's line takes it. 0 is part of the
--                            standard. A text item and a divider are neither.
--   line_item_use            a line departs from what the item is: it takes
--                            an offer, or leaves a page of the standard out.
--                            `used = offered ? row exists : no row`.
--
-- The choice is keyed by the line, the block and the page (`path`) or online
-- test (`setup_id`), not by the item's id: item ids do not survive the whole
-- write of a curriculum, block ids and pages do. A row for a page the block
-- holds no more stays and counts for nothing.
--
-- No row is written or changed: every page and online test there is stands
-- in the standard, and every course is told what it was told before.

ALTER TABLE curriculum_item ADD COLUMN offered INTEGER NOT NULL DEFAULT 0 CHECK (offered IN (0, 1));

CREATE TRIGGER curriculum_item_offer_insert BEFORE INSERT ON curriculum_item
WHEN NEW.offered = 1 AND NOT (NEW.kind = 'page' OR (NEW.kind = 'text' AND NEW.setup_id IS NOT NULL))
BEGIN SELECT RAISE(ABORT, 'exam: an offer that is no page and no online test'); END;
CREATE TRIGGER curriculum_item_offer_update BEFORE UPDATE OF offered, kind, setup_id ON curriculum_item
WHEN NEW.offered = 1 AND NOT (NEW.kind = 'page' OR (NEW.kind = 'text' AND NEW.setup_id IS NOT NULL))
BEGIN SELECT RAISE(ABORT, 'exam: an offer that is no page and no online test'); END;

CREATE TABLE line_item_use (
  line_id INTEGER NOT NULL REFERENCES line (id) ON DELETE CASCADE,
  block_id INTEGER NOT NULL REFERENCES curriculum_block (id) ON DELETE CASCADE,
  path TEXT,
  setup_id INTEGER,
  by TEXT,
  at TEXT NOT NULL,
  CHECK ((path IS NULL) <> (setup_id IS NULL))
);
CREATE UNIQUE INDEX line_item_use_page ON line_item_use (line_id, block_id, path) WHERE path IS NOT NULL;
CREATE UNIQUE INDEX line_item_use_setup ON line_item_use (line_id, block_id, setup_id) WHERE setup_id IS NOT NULL;
CREATE INDEX line_item_use_block ON line_item_use (block_id);

CREATE TRIGGER line_item_use_of_the_curriculum_insert BEFORE INSERT ON line_item_use
WHEN NOT EXISTS (SELECT 1 FROM line l JOIN curriculum_block b ON b.curriculum_id = l.curriculum_id WHERE l.id = NEW.line_id AND b.id = NEW.block_id)
BEGIN SELECT RAISE(ABORT, 'exam: a block of another curriculum'); END;
CREATE TRIGGER line_item_use_of_the_curriculum_update BEFORE UPDATE OF line_id, block_id ON line_item_use
WHEN NOT EXISTS (SELECT 1 FROM line l JOIN curriculum_block b ON b.curriculum_id = l.curriculum_id WHERE l.id = NEW.line_id AND b.id = NEW.block_id)
BEGIN SELECT RAISE(ABORT, 'exam: a block of another curriculum'); END;

-- What a page is in its block changes: a row means "takes" while the page is
-- an offer and "leaves out" while it is not, so the rows of that block and
-- page would read the other way round. The rows of open lines are dropped:
-- into the standard everybody uses the page, out of it nobody does. A line of
-- a stretch that ended (`line.closed_at`) goes on using what it used: its
-- state is turned into the row of the other meaning, or into none.
--
-- A page that stands twice in one block is an offer only when each of its
-- items there is one, so the trigger runs when the last item that decides
-- changes: no other item of the page in the block is part of the standard. An
-- item that changes its block in the same statement is no change of what the
-- page is there (`moveItem`).
CREATE TRIGGER curriculum_item_page_offered AFTER UPDATE OF offered ON curriculum_item
WHEN OLD.offered <> NEW.offered AND OLD.block_id = NEW.block_id AND NEW.kind = 'page'
  AND NOT EXISTS (SELECT 1 FROM curriculum_item o WHERE o.block_id = NEW.block_id AND o.id <> NEW.id AND o.kind = 'page' AND o.path = NEW.path AND o.offered = 0)
BEGIN
  DELETE FROM line_item_use WHERE block_id = NEW.block_id AND path = NEW.path AND line_id IN (SELECT id FROM line WHERE closed_at IS NULL);
  UPDATE line_item_use SET at = '' WHERE block_id = NEW.block_id AND path = NEW.path;
  INSERT INTO line_item_use (line_id, block_id, path, setup_id, by, at)
    SELECT l.id, NEW.block_id, NEW.path, NULL, NULL, strftime('%Y-%m-%dT%H:%M:%fZ', 'now') FROM line l JOIN curriculum_block b ON b.curriculum_id = l.curriculum_id
    WHERE b.id = NEW.block_id AND l.closed_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM line_item_use u WHERE u.line_id = l.id AND u.block_id = NEW.block_id AND u.path = NEW.path);
  DELETE FROM line_item_use WHERE block_id = NEW.block_id AND path = NEW.path AND at = '';
END;
CREATE TRIGGER curriculum_item_test_offered AFTER UPDATE OF offered ON curriculum_item
WHEN OLD.offered <> NEW.offered AND OLD.block_id = NEW.block_id AND NEW.kind = 'text' AND NEW.setup_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM curriculum_item o WHERE o.block_id = NEW.block_id AND o.id <> NEW.id AND o.path IS NULL AND o.setup_id = NEW.setup_id AND o.offered = 0)
BEGIN
  DELETE FROM line_item_use WHERE block_id = NEW.block_id AND setup_id = NEW.setup_id AND line_id IN (SELECT id FROM line WHERE closed_at IS NULL);
  UPDATE line_item_use SET at = '' WHERE block_id = NEW.block_id AND setup_id = NEW.setup_id;
  INSERT INTO line_item_use (line_id, block_id, path, setup_id, by, at)
    SELECT l.id, NEW.block_id, NULL, NEW.setup_id, NULL, strftime('%Y-%m-%dT%H:%M:%fZ', 'now') FROM line l JOIN curriculum_block b ON b.curriculum_id = l.curriculum_id
    WHERE b.id = NEW.block_id AND l.closed_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM line_item_use u WHERE u.line_id = l.id AND u.block_id = NEW.block_id AND u.setup_id = NEW.setup_id);
  DELETE FROM line_item_use WHERE block_id = NEW.block_id AND setup_id = NEW.setup_id AND at = '';
END;
