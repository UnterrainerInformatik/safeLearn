-- A closed question can be opened again after the attempt was submitted, while
-- its sitting is open (exam-reopen-after-submission D4). The attempt then runs
-- again and loses its result until it is submitted anew; the opening keeps
-- what it had:
--
--   attempt_reopen.submitted_before  when the attempt had been submitted; null
--                                    when it was being written
--   attempt_reopen.score_before      its points then; null likewise

ALTER TABLE attempt_reopen ADD COLUMN submitted_before TEXT;
ALTER TABLE attempt_reopen ADD COLUMN score_before INTEGER;
