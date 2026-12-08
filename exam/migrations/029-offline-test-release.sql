-- The release of an offline test (`offline-test`, offline-test-grade-release
-- design D1): until the teacher releases the test, none of its column reaches
-- a student. `released_at` is the time of the release, NULL while the test is
-- not released. It belongs to the test, like the factor A:B, and the column
-- reaches it through `test.assessment_id`. Read only for an offline test; an
-- online test keeps NULL and nothing reads it.
--
-- Every offline test that exists now counts as released, so no result a
-- student already sees disappears. Every offline test created afterwards, a
-- copied one included, starts with NULL.
ALTER TABLE test ADD COLUMN released_at TEXT;
UPDATE test SET released_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE kind = 'offline';
