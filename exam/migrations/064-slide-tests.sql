-- The presentations of a curriculum that require a test (`slide-tests`,
-- design D1).
--
--   curriculum_test_slide  the mark "test required" of a page, by curriculum
--                          and path, as ticks are stored (062): the same
--                          wherever the page stands, kept when items move and
--                          when the curriculum is written anew
--
-- Only a `PRES` page carries it, which `exam/planned-setup.js` checks: the
-- kind is read from the page's name and stored nowhere. A slide's question
-- set is derived from the question pool and never stored. Only adds; every
-- existing row reads as before.
CREATE TABLE curriculum_test_slide (
  curriculum_id INTEGER NOT NULL REFERENCES curriculum (id) ON DELETE CASCADE,
  path TEXT NOT NULL CHECK (path <> ''),
  PRIMARY KEY (curriculum_id, path)
);
