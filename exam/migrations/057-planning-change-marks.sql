-- Who last wrote an entry of a planning record and when, and when a teacher
-- last opened its page (planning-page-insights D2).
--
--   added_at     when the entry came into the record
--   written_at   when its content - page or text, note, in a lesson log its
--                "up to" and "from" - was last written
--   written_by   by which user
--   written_via  on a page or through an MCP tool
--
-- Null for everything written before this migration: such an entry never
-- counts as changed. Task bricks and dividers never carry them.
--
--   planning_visit  per teacher and record: `seen_at`, the last opening of its
--                   page, and `since`, the last opening of the visit before
--                   the present one. Read only for the teacher it belongs to;
--                   deleted with the record.
--
-- Only adds; every existing row stays as it is.

ALTER TABLE curriculum_item ADD COLUMN added_at TEXT;
ALTER TABLE curriculum_item ADD COLUMN written_at TEXT;
ALTER TABLE curriculum_item ADD COLUMN written_by TEXT CHECK (written_by IS NULL OR length(written_by) BETWEEN 1 AND 256);
ALTER TABLE curriculum_item ADD COLUMN written_via TEXT CHECK (written_via IS NULL OR written_via IN ('page', 'mcp'));

ALTER TABLE forecast_entry ADD COLUMN added_at TEXT;
ALTER TABLE forecast_entry ADD COLUMN written_at TEXT;
ALTER TABLE forecast_entry ADD COLUMN written_by TEXT CHECK (written_by IS NULL OR length(written_by) BETWEEN 1 AND 256);
ALTER TABLE forecast_entry ADD COLUMN written_via TEXT CHECK (written_via IS NULL OR written_via IN ('page', 'mcp'));

ALTER TABLE plan_entry ADD COLUMN added_at TEXT;
ALTER TABLE plan_entry ADD COLUMN written_at TEXT;
ALTER TABLE plan_entry ADD COLUMN written_by TEXT CHECK (written_by IS NULL OR length(written_by) BETWEEN 1 AND 256);
ALTER TABLE plan_entry ADD COLUMN written_via TEXT CHECK (written_via IS NULL OR written_via IN ('page', 'mcp'));

CREATE TABLE planning_visit (
  username TEXT NOT NULL CHECK (length(username) BETWEEN 1 AND 256),
  record_kind TEXT NOT NULL CHECK (record_kind IN ('curriculum', 'forecast', 'course')),
  record_id INTEGER NOT NULL,
  since TEXT NOT NULL,
  seen_at TEXT NOT NULL,
  PRIMARY KEY (username, record_kind, record_id)
);
CREATE INDEX planning_visit_record ON planning_visit (record_kind, record_id);

CREATE TRIGGER planning_visit_curriculum_gone AFTER DELETE ON curriculum
BEGIN DELETE FROM planning_visit WHERE record_kind = 'curriculum' AND record_id = OLD.id; END;
CREATE TRIGGER planning_visit_forecast_gone AFTER DELETE ON forecast
BEGIN DELETE FROM planning_visit WHERE record_kind = 'forecast' AND record_id = OLD.id; END;
CREATE TRIGGER planning_visit_course_gone AFTER DELETE ON course
BEGIN DELETE FROM planning_visit WHERE record_kind = 'course' AND record_id = OLD.id; END;
