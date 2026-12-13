-- submission-groups follow-up: the teacher who created an assignment, for its description on the platform
-- ("safeLearn / created by <teacher> on <date> · ..."). Older rows stay without one.
ALTER TABLE submission_assignment ADD COLUMN created_by TEXT;
