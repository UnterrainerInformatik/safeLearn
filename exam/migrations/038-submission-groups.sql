-- foreign_keys: off
-- Group assignments of a project (`submission-groups`, design D1, D2).
--
--   submission_assignment  rebuilt with a surrogate `id`, so a project with
--                          one assignment per group holds one row per
--                          handout. `handout_id` is NULL for a column-wide
--                          assignment (every individual one, and a project's
--                          one team assignment) and names the handout for
--                          `team_per_group`; unique per (column, handout).
--                          `kind` is fixed when the row is made: `individual`,
--                          `team` or `team_per_group`. `max_group_size` is
--                          the group size limit last written for a team
--                          assignment.
--                          Removing a handout
--                          drops its row only; its assignment stays on the
--                          platform, as a deleted column's does.
--   submission_project     the kind chosen for a project's assignment, one row
--                          per project that has one: kept apart from the
--                          assignment rows, since a project with one
--                          assignment per group may have no handout yet,
--                          and a handout added later needs to know it.
--                          `lang` is the language of the teacher who chose
--                          it, in which its group names are written.
--   submission_team        one row per group team the server made: the
--                          assignment it belongs to, the handout (group) it
--                          stands for - NULL once that handout was removed,
--                          so the server still knows the team and empties it
--                          of the students it manages -, the team's slug, id
--                          and counter, the display name, the logins on it
--                          after the last sync (sorted JSON), the logins that
--                          sync set back after a change made on the platform
--                          (`drift`), and its state. A team whose creation
--                          failed is a `failed` row without slug, which the
--                          retry fills in.
--
-- Every existing row becomes `individual` with `handout_id` NULL, so nothing
-- changes for existing columns. All three tables get the closed-year triggers
-- 010-year-change.sql asks of a table with a path to `school_year`.

-- The trigger on `assessment` names the old table; it is made again below.
DROP TRIGGER submission_assignment_follow;

CREATE TABLE submission_assignment_new (
  id INTEGER PRIMARY KEY,
  assessment_id INTEGER NOT NULL REFERENCES assessment (id) ON DELETE CASCADE,
  handout_id INTEGER REFERENCES project_handout (id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'individual' CHECK (kind IN ('individual', 'team', 'team_per_group')),
  platform TEXT NOT NULL CHECK (platform <> ''),
  binding TEXT NOT NULL CHECK (json_valid(binding)),
  slug TEXT,
  template TEXT,
  state TEXT NOT NULL CHECK (state IN ('pending', 'created', 'stale', 'failed')),
  error TEXT,
  accept_link TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  closed INTEGER NOT NULL DEFAULT 0 CHECK (closed IN (0, 1)),
  closed_at TEXT,
  closed_by TEXT CHECK (closed_by IS NULL OR closed_by <> ''),
  closed_for_date TEXT,
  window_dirty INTEGER NOT NULL DEFAULT 0 CHECK (window_dirty IN (0, 1)),
  max_group_size INTEGER CHECK (max_group_size IS NULL OR max_group_size >= 2),
  CHECK (state NOT IN ('created', 'stale') OR (slug IS NOT NULL AND accept_link IS NOT NULL)),
  CHECK ((kind = 'team_per_group') = (handout_id IS NOT NULL))
);

INSERT INTO submission_assignment_new
  (assessment_id, handout_id, kind, platform, binding, slug, template, state, error, accept_link, created_at, updated_at,
   closed, closed_at, closed_by, closed_for_date, window_dirty)
SELECT assessment_id, NULL, 'individual', platform, binding, slug, template, state, error, accept_link, created_at, updated_at,
   closed, closed_at, closed_by, closed_for_date, window_dirty
FROM submission_assignment ORDER BY assessment_id;

DROP TABLE submission_assignment;
ALTER TABLE submission_assignment_new RENAME TO submission_assignment;

-- One column-wide row per column, one row per handout of a column.
CREATE UNIQUE INDEX submission_assignment_column ON submission_assignment (assessment_id) WHERE handout_id IS NULL;
CREATE UNIQUE INDEX submission_assignment_handout ON submission_assignment (assessment_id, handout_id) WHERE handout_id IS NOT NULL;
CREATE INDEX submission_assignment_handout_id ON submission_assignment (handout_id);

-- A handout's assignment belongs to a handout of its own project.
CREATE TRIGGER submission_assignment_own_handout BEFORE INSERT ON submission_assignment
WHEN NEW.handout_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM project_handout WHERE id = NEW.handout_id AND assessment_id = NEW.assessment_id)
BEGIN SELECT RAISE(ABORT, 'exam: handout of another project'); END;

-- Renaming or redating the column marks its created assignments out of date (035, now for every row of the column).
CREATE TRIGGER submission_assignment_follow AFTER UPDATE OF name, held_on ON assessment
WHEN OLD.name IS NOT NEW.name OR OLD.held_on IS NOT NEW.held_on
BEGIN
  UPDATE submission_assignment SET state = 'stale', error = NULL, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE assessment_id = NEW.id AND state IN ('created', 'stale');
END;

-- submission_assignment: its year through assessment_id (assessment)
CREATE TRIGGER submission_assignment_closed_year_insert BEFORE INSERT ON submission_assignment
WHEN EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = NEW.assessment_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER submission_assignment_closed_year_update BEFORE UPDATE ON submission_assignment
WHEN EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = OLD.assessment_id AND y.closed_at IS NOT NULL)
  OR EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = NEW.assessment_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER submission_assignment_closed_year_delete BEFORE DELETE ON submission_assignment
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = OLD.assessment_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;

CREATE TABLE submission_project (
  assessment_id INTEGER PRIMARY KEY REFERENCES assessment (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('individual', 'team', 'team_per_group')),
  lang TEXT NOT NULL DEFAULT 'en' CHECK (lang IN ('en', 'de')),
  created_at TEXT NOT NULL
);

-- Existing project assignments are individual.
INSERT INTO submission_project (assessment_id, kind, created_at)
SELECT s.assessment_id, 'individual', s.created_at FROM submission_assignment s JOIN assessment a ON a.id = s.assessment_id WHERE a.kind = 'project';

CREATE TRIGGER submission_project_project_only BEFORE INSERT ON submission_project
WHEN NOT EXISTS (SELECT 1 FROM assessment WHERE id = NEW.assessment_id AND kind = 'project')
BEGIN SELECT RAISE(ABORT, 'exam: not a project'); END;

-- submission_project: its year through assessment_id (assessment)
CREATE TRIGGER submission_project_closed_year_insert BEFORE INSERT ON submission_project
WHEN EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = NEW.assessment_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER submission_project_closed_year_update BEFORE UPDATE ON submission_project
WHEN EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = OLD.assessment_id AND y.closed_at IS NOT NULL)
  OR EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = NEW.assessment_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER submission_project_closed_year_delete BEFORE DELETE ON submission_project
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE a.id = OLD.assessment_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;

CREATE TABLE submission_team (
  id INTEGER PRIMARY KEY,
  assignment_id INTEGER NOT NULL REFERENCES submission_assignment (id) ON DELETE CASCADE,
  handout_id INTEGER REFERENCES project_handout (id) ON DELETE SET NULL,
  slug TEXT CHECK (slug IS NULL OR slug <> ''),
  team_id INTEGER,
  counter INTEGER CHECK (counter IS NULL OR counter >= 1),
  name TEXT,
  members TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(members)),
  drift TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(drift)),
  state TEXT NOT NULL DEFAULT 'created' CHECK (state IN ('created', 'stale', 'failed')),
  error TEXT,
  updated_at TEXT NOT NULL,
  UNIQUE (assignment_id, slug),
  CHECK ((slug IS NULL) = (counter IS NULL)),
  CHECK (slug IS NOT NULL OR state = 'failed')
);
-- One team per group of an assignment; a removed handout's teams are kept with NULL.
CREATE UNIQUE INDEX submission_team_group ON submission_team (assignment_id, handout_id) WHERE handout_id IS NOT NULL;
CREATE INDEX submission_team_handout ON submission_team (handout_id);

-- submission_team: its year through assignment_id (submission_assignment, assessment)
CREATE TRIGGER submission_team_closed_year_insert BEFORE INSERT ON submission_team
WHEN EXISTS (SELECT 1 FROM submission_assignment s JOIN assessment a ON a.id = s.assessment_id JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE s.id = NEW.assignment_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER submission_team_closed_year_update BEFORE UPDATE ON submission_team
WHEN EXISTS (SELECT 1 FROM submission_assignment s JOIN assessment a ON a.id = s.assessment_id JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE s.id = OLD.assignment_id AND y.closed_at IS NOT NULL)
  OR EXISTS (SELECT 1 FROM submission_assignment s JOIN assessment a ON a.id = s.assessment_id JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE s.id = NEW.assignment_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER submission_team_closed_year_delete BEFORE DELETE ON submission_team
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM submission_assignment s JOIN assessment a ON a.id = s.assessment_id JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE s.id = OLD.assignment_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
