-- A homework's assignment is named "HW - <name>" on the platform unless its
-- name already says homework, and every description starts with what the
-- column is ("safeLearn / Homework "<name>" · <class> <subject> · created by
-- ... · #<id>"). The homework assignments created before are marked out of
-- date, so the next write of the module renames them and rewrites their
-- description; their slug stays, an accepted repository is not touched.
UPDATE submission_assignment SET state = 'stale'
 WHERE state = 'created'
   AND error IS NULL
   AND assessment_id IN (SELECT id FROM assessment WHERE kind = 'homework');
