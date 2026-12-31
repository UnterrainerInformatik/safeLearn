-- foreign_keys: off
-- report: SELECT CASE WHEN COUNT(*) > 0 THEN COUNT(*) || ' block(s) a course had taken in moved to its class as a departure' END FROM course_block
-- The curriculum of a class over all its subjects (`study-programmes`,
-- `class-curriculum`, class-curriculum design 1 to 5).
--
--   programme                    a school type (Schulart): name, the code its
--                                classes' names end in (`hif`), the regulation
--                                it is taken from
--   programme_subject            a curriculum in a programme, at its place in
--                                the table of lessons, with the weekly lessons
--                                of the grades 1 to 5; 0 is "not taught"
--   curriculum.full_name         `Web- und Mobile Computing` beside `WMC`
--   class_block                  where a class teaches a block, when that is
--                                not where the school does
--   class_competence             a competence of the school a class words
--                                differently (`name`, `description`; NULL
--                                follows the school) or does not teach
--                                (`struck`)
--   competence.class_letters,    a competence only one class has; both NULL
--   competence.class_entry       for a competence of the school
--   block_need                   a block that needs another, of any curriculum
--
-- A class over its school years is no record: it is the name without its
-- leading digit (`letters`, `chif`) and the year it started in (`entry`, the
-- start of a school year less the grade plus one), read from the names
-- (`cohortOf` in `exam/classes.js`). What a class holds is keyed by the two, so
-- it belongs to no school year, carries no closed-year trigger and needs no
-- step when the next year's class is created.
--
-- `competence` is rebuilt, as 062 rebuilt `assessment`: its UNIQUE
-- (curriculum_id, name) would keep two classes from naming a competence of
-- their own alike, and SQLite drops no constraint in place. The names of the
-- school's competences stay unique within the curriculum, a class's own within
-- that class. Every row keeps its id; the tables that reference `competence`
-- do so by name and are not touched. The runner checks every reference before
-- the commit.
--
-- `course_block` (066) goes: each block a course had taken in becomes a
-- departure of the course's class, in the first semester of the course's
-- grade, unless the block stands in that grade by now.

CREATE TABLE programme (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (length(trim(name)) BETWEEN 1 AND 80),
  code TEXT NOT NULL UNIQUE CHECK (length(code) BETWEEN 2 AND 16 AND code NOT GLOB '*[^0-9a-z]*'),
  source TEXT NOT NULL DEFAULT '' CHECK (length(source) <= 300),
  -- Who wrote it last and when.
  written_by TEXT CHECK (written_by IS NULL OR length(written_by) BETWEEN 1 AND 256),
  written_at TEXT
);

CREATE TABLE programme_subject (
  programme_id INTEGER NOT NULL REFERENCES programme (id) ON DELETE CASCADE,
  curriculum_id INTEGER NOT NULL REFERENCES curriculum (id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position >= 0),
  lessons_1 INTEGER NOT NULL DEFAULT 0 CHECK (lessons_1 BETWEEN 0 AND 20),
  lessons_2 INTEGER NOT NULL DEFAULT 0 CHECK (lessons_2 BETWEEN 0 AND 20),
  lessons_3 INTEGER NOT NULL DEFAULT 0 CHECK (lessons_3 BETWEEN 0 AND 20),
  lessons_4 INTEGER NOT NULL DEFAULT 0 CHECK (lessons_4 BETWEEN 0 AND 20),
  lessons_5 INTEGER NOT NULL DEFAULT 0 CHECK (lessons_5 BETWEEN 0 AND 20),
  PRIMARY KEY (programme_id, curriculum_id),
  CHECK (lessons_1 + lessons_2 + lessons_3 + lessons_4 + lessons_5 > 0)
);
CREATE INDEX programme_subject_curriculum ON programme_subject (curriculum_id);

ALTER TABLE curriculum ADD COLUMN full_name TEXT NOT NULL DEFAULT '' CHECK (length(full_name) <= 120);

-- `competence` with the class a competence belongs to, and without the UNIQUE
-- over the whole curriculum.
CREATE TABLE new_competence (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  curriculum_id INTEGER NOT NULL REFERENCES curriculum (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  name TEXT NOT NULL COLLATE NOCASE,
  description TEXT NOT NULL DEFAULT '',
  semester INTEGER CHECK (semester IS NULL OR semester IN (1, 2)),
  written_at TEXT,
  written_by TEXT,
  written_via TEXT,
  legal_id INTEGER REFERENCES legal_competence (id) ON DELETE SET NULL,
  grade INTEGER CHECK (grade IS NULL OR grade BETWEEN 1 AND 9),
  class_letters TEXT CHECK (class_letters IS NULL OR length(class_letters) BETWEEN 1 AND 31),
  class_entry INTEGER,
  CHECK ((class_letters IS NULL) = (class_entry IS NULL))
);
INSERT INTO new_competence (id, curriculum_id, position, name, description, semester, written_at, written_by, written_via, legal_id, grade)
  SELECT id, curriculum_id, position, name, description, semester, written_at, written_by, written_via, legal_id, grade FROM competence;
-- No id is given twice: the new table counts on from where the old one stood.
DELETE FROM sqlite_sequence WHERE name = 'new_competence';
INSERT INTO sqlite_sequence (name, seq) SELECT 'new_competence', seq FROM sqlite_sequence WHERE name = 'competence';
DROP TABLE competence;
PRAGMA legacy_alter_table = ON;
ALTER TABLE new_competence RENAME TO competence;
PRAGMA legacy_alter_table = OFF;
CREATE INDEX competence_legal ON competence (legal_id);
CREATE UNIQUE INDEX competence_school_name ON competence (curriculum_id, name) WHERE class_letters IS NULL;
CREATE UNIQUE INDEX competence_class_name ON competence (curriculum_id, class_letters, class_entry, name) WHERE class_letters IS NOT NULL;

-- The triggers on `competence`, dropped with it, all as before (063, 066).
CREATE TRIGGER competence_legal_same_curriculum_insert BEFORE INSERT ON competence
WHEN NEW.legal_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM legal_competence WHERE id = NEW.legal_id AND curriculum_id = NEW.curriculum_id)
BEGIN SELECT RAISE(ABORT, 'exam: legal competence of another curriculum'); END;
CREATE TRIGGER competence_legal_same_curriculum_update BEFORE UPDATE OF legal_id, curriculum_id ON competence
WHEN NEW.legal_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM legal_competence WHERE id = NEW.legal_id AND curriculum_id = NEW.curriculum_id)
BEGIN SELECT RAISE(ABORT, 'exam: legal competence of another curriculum'); END;
CREATE TRIGGER competence_grade_insert BEFORE INSERT ON competence
WHEN NEW.grade IS NULL AND NEW.legal_id IS NULL
BEGIN SELECT RAISE(ABORT, 'exam: competence without a grade'); END;
CREATE TRIGGER competence_grade_update BEFORE UPDATE OF grade, legal_id ON competence
WHEN NEW.grade IS NULL AND NEW.legal_id IS NULL
BEGIN SELECT RAISE(ABORT, 'exam: competence without a grade'); END;

-- A class's own competence is ticked on gradebook columns and results alone:
-- on no page and on no online test.
CREATE TRIGGER competence_page_school_only BEFORE INSERT ON competence_page
WHEN EXISTS (SELECT 1 FROM competence WHERE id = NEW.competence_id AND class_letters IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: a class''s competence on a page'); END;
CREATE TRIGGER competence_setup_school_only BEFORE INSERT ON competence_setup
WHEN EXISTS (SELECT 1 FROM competence WHERE id = NEW.competence_id AND class_letters IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: a class''s competence on an online test'); END;

-- Where a class teaches a block. A row that says what the block says itself is
-- never written, and goes when the school moves the block there.
CREATE TABLE class_block (
  letters TEXT NOT NULL CHECK (length(letters) BETWEEN 1 AND 31),
  entry INTEGER NOT NULL,
  block_id INTEGER NOT NULL REFERENCES curriculum_block (id) ON DELETE CASCADE,
  grade INTEGER NOT NULL CHECK (grade BETWEEN 1 AND 9),
  semester INTEGER NOT NULL CHECK (semester IN (1, 2)),
  by TEXT,
  at TEXT NOT NULL,
  PRIMARY KEY (letters, entry, block_id)
);
CREATE INDEX class_block_block ON class_block (block_id);
CREATE TRIGGER class_block_same_as_school_insert BEFORE INSERT ON class_block
WHEN EXISTS (SELECT 1 FROM curriculum_block WHERE id = NEW.block_id AND grade = NEW.grade AND semester = NEW.semester)
BEGIN SELECT RAISE(ABORT, 'exam: a class''s place that is the school''s'); END;
CREATE TRIGGER class_block_same_as_school_update BEFORE UPDATE OF block_id, grade, semester ON class_block
WHEN EXISTS (SELECT 1 FROM curriculum_block WHERE id = NEW.block_id AND grade = NEW.grade AND semester = NEW.semester)
BEGIN SELECT RAISE(ABORT, 'exam: a class''s place that is the school''s'); END;
CREATE TRIGGER class_block_school_moved_there AFTER UPDATE OF grade, semester ON curriculum_block
BEGIN DELETE FROM class_block WHERE block_id = NEW.id AND grade = NEW.grade AND semester = NEW.semester; END;

-- A competence of the school as a class words it, or struck. A row that says
-- nothing is never written.
CREATE TABLE class_competence (
  letters TEXT NOT NULL CHECK (length(letters) BETWEEN 1 AND 31),
  entry INTEGER NOT NULL,
  competence_id INTEGER NOT NULL REFERENCES competence (id) ON DELETE CASCADE,
  name TEXT COLLATE NOCASE CHECK (name IS NULL OR length(trim(name)) BETWEEN 1 AND 80),
  description TEXT CHECK (description IS NULL OR length(description) <= 1000),
  struck INTEGER NOT NULL DEFAULT 0 CHECK (struck IN (0, 1)),
  by TEXT,
  at TEXT NOT NULL,
  PRIMARY KEY (letters, entry, competence_id),
  CHECK (struck = 1 OR name IS NOT NULL OR description IS NOT NULL)
);
CREATE INDEX class_competence_competence ON class_competence (competence_id);
CREATE TRIGGER class_competence_of_the_school BEFORE INSERT ON class_competence
WHEN EXISTS (SELECT 1 FROM competence WHERE id = NEW.competence_id AND class_letters IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: a class''s layer over a class''s own competence'); END;

-- What a block needs before it can start: the school's, for every class.
CREATE TABLE block_need (
  block_id INTEGER NOT NULL REFERENCES curriculum_block (id) ON DELETE CASCADE,
  needs_block_id INTEGER NOT NULL REFERENCES curriculum_block (id) ON DELETE CASCADE,
  -- Who set it and when.
  by TEXT CHECK (by IS NULL OR length(by) BETWEEN 1 AND 256),
  at TEXT,
  PRIMARY KEY (block_id, needs_block_id),
  CHECK (block_id <> needs_block_id)
);
CREATE INDEX block_need_needs ON block_need (needs_block_id);

-- What courses had taken in: the newest school year's first, so that it stands
-- where two years of one class disagree. A class without a grade has no class
-- over the years and had nothing to take in.
INSERT OR IGNORE INTO class_block (letters, entry, block_id, grade, semester, by, at)
  SELECT substr(c.name, 2),
         CAST(substr(y.starts_on, 1, 4) AS INTEGER) - CAST(substr(c.name, 1, 1) AS INTEGER) + 1,
         t.block_id, CAST(substr(c.name, 1, 1) AS INTEGER), 1, t.by, t.at
    FROM course_block t
    JOIN curriculum_block b ON b.id = t.block_id
    JOIN course k ON k.id = t.course_id
    JOIN class c ON c.id = k.class_id
    JOIN school_year y ON y.id = c.school_year_id
   WHERE substr(c.name, 1, 1) GLOB '[1-9]' AND length(c.name) > 1
     AND b.grade <> CAST(substr(c.name, 1, 1) AS INTEGER)
   ORDER BY y.starts_on DESC, t.at, t.course_id;

DROP TRIGGER course_block_other_curriculum;
DROP TABLE course_block;
