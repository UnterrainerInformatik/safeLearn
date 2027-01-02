-- foreign_keys: off
-- report: SELECT CASE WHEN COUNT(*) > 0 THEN COUNT(*) || ' curriculum(s) hold their legal competences and lines in a first regulation from now on' END FROM curriculum
-- report: SELECT CASE WHEN COUNT(*) > 0 THEN COUNT(*) || ' programme(s) hold their subjects in a first table of lessons from now on' END FROM programme
-- Regulations side by side (`regulations`, two-regulations design 1, 2): a new
-- regulation enters ascending by year, so a subject holds its legal
-- competences and a programme its table of lessons once per starting year, and
-- a class reads those of the year it started in.
--
--   curriculum_regulation      a regulation of a curriculum. `from_year` is
--                              the calendar year its first classes start in;
--                              NULL for the first one, which holds from the
--                              start. `default_line_id` is the line a class
--                              follows that chose none
--   legal_competence           belongs to a regulation now: names are unique
--                              within it. `origin_id` is the legal competence
--                              it was copied from, across any number of
--                              regulations the first one: two are the same
--                              when COALESCE(origin_id, id) agree. A plain
--                              number, so it outlives that one's deletion
--   line.regulation_id         the regulation a line, or a class's copy,
--                              belongs to
--   programme_table            a table of lessons of a programme, with its
--                              starting year and its source
--   programme_subject          belongs to a table now
--
-- Everything stored becomes the first regulation of its curriculum and the
-- first table of its programme. Every id stays, and so does where the ids of
-- the legal competences count on from. `curriculum.default_line_id` and
-- `programme.source` move to the regulation and the table.
--
-- A curriculum and a programme never stand without their first one: a trigger
-- makes it with them, whoever writes them.

CREATE TABLE curriculum_regulation (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  curriculum_id INTEGER NOT NULL REFERENCES curriculum (id) ON DELETE CASCADE,
  from_year INTEGER CHECK (from_year IS NULL OR from_year BETWEEN 2000 AND 2100),
  default_line_id INTEGER REFERENCES line (id) ON DELETE SET NULL,
  -- Who started it and when; NULL for a first one.
  written_by TEXT CHECK (written_by IS NULL OR length(written_by) BETWEEN 1 AND 256),
  written_at TEXT,
  written_via TEXT,
  UNIQUE (curriculum_id, from_year)
);
CREATE UNIQUE INDEX curriculum_regulation_first ON curriculum_regulation (curriculum_id) WHERE from_year IS NULL;
CREATE INDEX curriculum_regulation_default ON curriculum_regulation (default_line_id);

CREATE TABLE programme_table (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  programme_id INTEGER NOT NULL REFERENCES programme (id) ON DELETE CASCADE,
  from_year INTEGER CHECK (from_year IS NULL OR from_year BETWEEN 2000 AND 2100),
  source TEXT NOT NULL DEFAULT '' CHECK (length(source) <= 300),
  written_by TEXT CHECK (written_by IS NULL OR length(written_by) BETWEEN 1 AND 256),
  written_at TEXT,
  written_via TEXT,
  UNIQUE (programme_id, from_year)
);
CREATE UNIQUE INDEX programme_table_first ON programme_table (programme_id) WHERE from_year IS NULL;

-- Their ids start far from those of curricula and programmes, as the legal
-- competences' do from the competences' (063): an id of the one handed in for
-- an id of the other finds nothing instead of something else.
INSERT INTO sqlite_sequence (name, seq) VALUES ('curriculum_regulation', 200000), ('programme_table', 300000);

INSERT INTO curriculum_regulation (curriculum_id, default_line_id) SELECT id, default_line_id FROM curriculum ORDER BY id;
INSERT INTO programme_table (programme_id, source, written_by, written_at) SELECT id, source, written_by, written_at FROM programme ORDER BY id;

-- ------------------------------------------------------------------- lines

ALTER TABLE line ADD COLUMN regulation_id INTEGER REFERENCES curriculum_regulation (id);
UPDATE line SET regulation_id = (SELECT r.id FROM curriculum_regulation r WHERE r.curriculum_id = line.curriculum_id);
CREATE INDEX line_regulation ON line (regulation_id);

DROP TRIGGER curriculum_default_line_own;
ALTER TABLE curriculum DROP COLUMN default_line_id;
ALTER TABLE programme DROP COLUMN source;

-- ------------------------------------------------------ legal competences

DROP TRIGGER line_competence_legal_same_curriculum_insert;
DROP TRIGGER line_competence_legal_same_curriculum_update;
CREATE TABLE new_legal_competence (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  curriculum_id INTEGER NOT NULL REFERENCES curriculum (id) ON DELETE CASCADE,
  regulation_id INTEGER NOT NULL REFERENCES curriculum_regulation (id) ON DELETE CASCADE,
  -- The one it was copied from; no reference, see above.
  origin_id INTEGER,
  position INTEGER NOT NULL,
  name TEXT NOT NULL COLLATE NOCASE,
  description TEXT NOT NULL DEFAULT '',
  subject_matter TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT '',
  semester INTEGER CHECK (semester IS NULL OR semester IN (1, 2)),
  grade INTEGER CHECK (grade IS NULL OR grade BETWEEN 1 AND 9),
  taught_grade INTEGER CHECK (taught_grade IS NULL OR taught_grade BETWEEN 1 AND 9),
  taught_semester INTEGER CHECK (taught_semester IS NULL OR taught_semester IN (1, 2)),
  written_at TEXT,
  written_by TEXT,
  written_via TEXT,
  UNIQUE (regulation_id, name)
);
INSERT INTO new_legal_competence (id, curriculum_id, regulation_id, position, name, description, subject_matter, source, semester, grade, taught_grade, taught_semester, written_at, written_by, written_via)
  SELECT l.id, l.curriculum_id, r.id, l.position, l.name, l.description, l.subject_matter, l.source, l.semester, l.grade, l.taught_grade, l.taught_semester, l.written_at, l.written_by, l.written_via
    FROM legal_competence l JOIN curriculum_regulation r ON r.curriculum_id = l.curriculum_id;
-- No id is given twice: the new table counts on from where the old one stood.
DELETE FROM sqlite_sequence WHERE name = 'new_legal_competence';
INSERT INTO sqlite_sequence (name, seq) SELECT 'new_legal_competence', seq FROM sqlite_sequence WHERE name = 'legal_competence';
DROP TABLE legal_competence;
-- A rename checks every trigger of the schema, so it runs in the legacy mode, as in 068.
PRAGMA legacy_alter_table = ON;
ALTER TABLE new_legal_competence RENAME TO legal_competence;
PRAGMA legacy_alter_table = OFF;
CREATE INDEX legal_competence_curriculum ON legal_competence (curriculum_id, position);
CREATE INDEX legal_competence_regulation ON legal_competence (regulation_id, grade, position);
CREATE UNIQUE INDEX legal_competence_origin ON legal_competence (regulation_id, origin_id) WHERE origin_id IS NOT NULL;

-- The triggers on `legal_competence`, dropped with it, all as before (066, 068).
CREATE TRIGGER legal_competence_grade_insert BEFORE INSERT ON legal_competence
WHEN NEW.grade IS NULL
BEGIN SELECT RAISE(ABORT, 'exam: legal competence without a grade'); END;
CREATE TRIGGER legal_competence_grade_update BEFORE UPDATE OF grade ON legal_competence
WHEN NEW.grade IS NULL
BEGIN SELECT RAISE(ABORT, 'exam: legal competence without a grade'); END;
CREATE TRIGGER legal_competence_gone_grade BEFORE DELETE ON legal_competence
BEGIN UPDATE line_competence SET grade = COALESCE(OLD.taught_grade, OLD.grade) WHERE legal_id = OLD.id AND grade IS NULL; END;
CREATE TRIGGER legal_competence_of_the_regulation_insert BEFORE INSERT ON legal_competence
WHEN NOT EXISTS (SELECT 1 FROM curriculum_regulation WHERE id = NEW.regulation_id AND curriculum_id = NEW.curriculum_id)
BEGIN SELECT RAISE(ABORT, 'exam: a regulation of another curriculum'); END;
CREATE TRIGGER legal_competence_of_the_regulation_update BEFORE UPDATE OF regulation_id, curriculum_id ON legal_competence
WHEN NOT EXISTS (SELECT 1 FROM curriculum_regulation WHERE id = NEW.regulation_id AND curriculum_id = NEW.curriculum_id)
BEGIN SELECT RAISE(ABORT, 'exam: a regulation of another curriculum'); END;

-- -------------------------------------------------------- tables of lessons

CREATE TABLE new_programme_subject (
  table_id INTEGER NOT NULL REFERENCES programme_table (id) ON DELETE CASCADE,
  curriculum_id INTEGER NOT NULL REFERENCES curriculum (id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position >= 0),
  lessons_1 INTEGER NOT NULL DEFAULT 0 CHECK (lessons_1 BETWEEN 0 AND 20),
  lessons_2 INTEGER NOT NULL DEFAULT 0 CHECK (lessons_2 BETWEEN 0 AND 20),
  lessons_3 INTEGER NOT NULL DEFAULT 0 CHECK (lessons_3 BETWEEN 0 AND 20),
  lessons_4 INTEGER NOT NULL DEFAULT 0 CHECK (lessons_4 BETWEEN 0 AND 20),
  lessons_5 INTEGER NOT NULL DEFAULT 0 CHECK (lessons_5 BETWEEN 0 AND 20),
  PRIMARY KEY (table_id, curriculum_id),
  CHECK (lessons_1 + lessons_2 + lessons_3 + lessons_4 + lessons_5 > 0)
);
INSERT INTO new_programme_subject (table_id, curriculum_id, position, lessons_1, lessons_2, lessons_3, lessons_4, lessons_5)
  SELECT t.id, s.curriculum_id, s.position, s.lessons_1, s.lessons_2, s.lessons_3, s.lessons_4, s.lessons_5
    FROM programme_subject s JOIN programme_table t ON t.programme_id = s.programme_id;
DROP TABLE programme_subject;
ALTER TABLE new_programme_subject RENAME TO programme_subject;
CREATE INDEX programme_subject_curriculum ON programme_subject (curriculum_id);

-- ----------------------------------------------------- what belongs to what

CREATE TRIGGER curriculum_first_regulation AFTER INSERT ON curriculum
BEGIN INSERT INTO curriculum_regulation (curriculum_id) VALUES (NEW.id); END;
CREATE TRIGGER programme_first_table AFTER INSERT ON programme
BEGIN INSERT INTO programme_table (programme_id) VALUES (NEW.id); END;

CREATE TRIGGER line_regulation_insert BEFORE INSERT ON line
WHEN NOT EXISTS (SELECT 1 FROM curriculum_regulation WHERE id = NEW.regulation_id AND curriculum_id = NEW.curriculum_id)
BEGIN SELECT RAISE(ABORT, 'exam: a line without a regulation of its curriculum'); END;
-- Its competences stand under that regulation's legal competences: a line never changes it.
CREATE TRIGGER line_regulation_update BEFORE UPDATE OF regulation_id, curriculum_id ON line
WHEN NEW.regulation_id IS NOT OLD.regulation_id OR NEW.curriculum_id <> OLD.curriculum_id
BEGIN SELECT RAISE(ABORT, 'exam: a line stays in its regulation'); END;

CREATE TRIGGER regulation_default_line_insert BEFORE INSERT ON curriculum_regulation
WHEN NEW.default_line_id IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'exam: a default line of another regulation'); END;
CREATE TRIGGER regulation_default_line_update BEFORE UPDATE OF default_line_id ON curriculum_regulation
WHEN NEW.default_line_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM line WHERE id = NEW.default_line_id AND regulation_id = NEW.id AND name IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: a default line of another regulation'); END;

CREATE TRIGGER line_competence_legal_same_regulation_insert BEFORE INSERT ON line_competence
WHEN NEW.legal_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM legal_competence g JOIN line l ON l.regulation_id = g.regulation_id WHERE g.id = NEW.legal_id AND l.id = NEW.line_id)
BEGIN SELECT RAISE(ABORT, 'exam: legal competence of another regulation'); END;
CREATE TRIGGER line_competence_legal_same_regulation_update BEFORE UPDATE OF legal_id, line_id ON line_competence
WHEN NEW.legal_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM legal_competence g JOIN line l ON l.regulation_id = g.regulation_id WHERE g.id = NEW.legal_id AND l.id = NEW.line_id)
BEGIN SELECT RAISE(ABORT, 'exam: legal competence of another regulation'); END;
