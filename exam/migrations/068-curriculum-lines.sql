-- foreign_keys: off
-- report: SELECT CASE WHEN COUNT(*) > 0 THEN COUNT(*) || ' line(s) `Standard` created, one for each curriculum with competences, as its default line' END FROM (SELECT DISTINCT curriculum_id FROM competence WHERE class_letters IS NULL)
-- report: SELECT CASE WHEN COUNT(*) > 0 THEN COUNT(*) || ' link(s) from a block to a competence derived from the ticks of its pages and online tests' END FROM (SELECT i.block_id, t.competence_id FROM curriculum_item i JOIN curriculum_block b ON b.id = i.block_id JOIN competence_page t ON t.curriculum_id = b.curriculum_id AND t.path = i.path UNION SELECT i.block_id, t.competence_id FROM curriculum_item i JOIN competence_setup t ON t.setup_id = i.setup_id WHERE i.path IS NULL)
-- report: SELECT CASE WHEN COUNT(*) > 0 THEN COUNT(*) || ' class(es) planned for themselves in a subject from now on, each on a copy with what it held of its own' END FROM (SELECT b.curriculum_id, t.letters, t.entry FROM class_block t JOIN curriculum_block b ON b.id = t.block_id UNION SELECT c.curriculum_id, t.letters, t.entry FROM class_competence t JOIN competence c ON c.id = t.competence_id UNION SELECT curriculum_id, class_letters, class_entry FROM competence WHERE class_letters IS NOT NULL)
-- report: SELECT CASE WHEN COUNT(*) > 0 THEN 'online test(s) in a curriculum with competences, whose block may need a link for what the test derives: ' || GROUP_CONCAT(name || ' / ' || title, '; ') END FROM (SELECT cu.name, s.title FROM planned_setup s JOIN curriculum cu ON cu.id = s.curriculum_id WHERE s.kind = 'onlinetest' AND s.path IS NULL AND EXISTS (SELECT 1 FROM competence c WHERE c.curriculum_id = s.curriculum_id) ORDER BY cu.name, s.title)
-- The lines of a curriculum (`curriculum-lines`, curriculum-lines design 1 to
-- 4): a teacher's way through a subject, which a class follows or holds a copy
-- of.
--
--   line                      a line of a curriculum. A teachers' line has a
--                             `name`; a class's own copy has none and carries
--                             the class over its years (`class_letters`,
--                             `class_entry`) and the day it was cut loose
--                             (`cut_at`). `copied_from` names the line it was
--                             copied from and `copied_from_name` keeps that
--                             line's name once it is gone.
--   line_owner                the teachers who own a teachers' line
--   line_block                where a line places a block, when that is not
--                             where the school does (`class_block` before)
--   line_competence           a competence as a line holds it: its place,
--                             name, description, semester, grade and legal
--                             competence
--   line_block_competence     a block covers a competence, in a line
--   class_line                the line a class follows in a curriculum, or
--                             its own copy; no row follows the default line
--   curriculum.default_line_id  the line a class follows that chose none
--
-- `competence` keeps a competence's identity alone, its id and its curriculum:
-- a copy of a line holds the same competences under the same ids, so a tick of
-- a gradebook column (`assessment_competence`, `test_competence`,
-- `result_competence`) counts in every line that holds its competence, and no
-- such row is touched here. A competence no line holds any more goes, and the
-- gradebook's ticks with it.
--
-- `competence_page` and `competence_setup`, the ticks of pages and of online
-- tests, belong to a line from now on and are rebuilt with it in their key.
--
-- What was stored is carried over: the competences of each curriculum become
-- its line `Standard`, without owners, which is its default line; a block
-- covers there what was ticked on one of its pages or online tests; and each
-- class that held a place, a wording, a strike or a competence of its own gets
-- its copy of `Standard` with those. `class_block`, `class_competence` and the
-- class columns of `competence` go.

CREATE TABLE line (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  curriculum_id INTEGER NOT NULL REFERENCES curriculum (id) ON DELETE CASCADE,
  name TEXT COLLATE NOCASE CHECK (name IS NULL OR length(trim(name)) BETWEEN 1 AND 80),
  class_letters TEXT CHECK (class_letters IS NULL OR length(class_letters) BETWEEN 1 AND 31),
  class_entry INTEGER,
  copied_from INTEGER REFERENCES line (id) ON DELETE SET NULL,
  copied_from_name TEXT,
  cut_at TEXT,
  created_by TEXT CHECK (created_by IS NULL OR length(created_by) BETWEEN 1 AND 256),
  created_at TEXT,
  CHECK ((class_letters IS NULL) = (class_entry IS NULL)),
  -- Either a teachers' line with a name, or a class's copy without one.
  CHECK ((name IS NULL) <> (class_letters IS NULL))
);
CREATE UNIQUE INDEX line_name ON line (curriculum_id, name) WHERE name IS NOT NULL;
CREATE UNIQUE INDEX line_class ON line (curriculum_id, class_letters, class_entry) WHERE class_letters IS NOT NULL;
CREATE INDEX line_copied_from ON line (copied_from);

CREATE TABLE line_owner (
  line_id INTEGER NOT NULL REFERENCES line (id) ON DELETE CASCADE,
  username TEXT NOT NULL CHECK (length(username) BETWEEN 1 AND 256),
  PRIMARY KEY (line_id, username)
);
CREATE TRIGGER line_owner_of_a_teachers_line BEFORE INSERT ON line_owner
WHEN EXISTS (SELECT 1 FROM line WHERE id = NEW.line_id AND name IS NULL)
BEGIN SELECT RAISE(ABORT, 'exam: an owner of a class''s copy'); END;

ALTER TABLE curriculum ADD COLUMN default_line_id INTEGER REFERENCES line (id) ON DELETE SET NULL;
CREATE TRIGGER curriculum_default_line_own BEFORE UPDATE OF default_line_id ON curriculum
WHEN NEW.default_line_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM line WHERE id = NEW.default_line_id AND curriculum_id = NEW.id AND name IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: a default line of another curriculum'); END;

-- Where a line places a block. A row that says what the block says itself is
-- never written, and goes when the school moves the block there.
CREATE TABLE line_block (
  line_id INTEGER NOT NULL REFERENCES line (id) ON DELETE CASCADE,
  block_id INTEGER NOT NULL REFERENCES curriculum_block (id) ON DELETE CASCADE,
  grade INTEGER NOT NULL CHECK (grade BETWEEN 1 AND 9),
  semester INTEGER NOT NULL CHECK (semester IN (1, 2)),
  by TEXT,
  at TEXT NOT NULL,
  PRIMARY KEY (line_id, block_id)
);
CREATE INDEX line_block_block ON line_block (block_id);
CREATE TRIGGER line_block_same_as_school_insert BEFORE INSERT ON line_block
WHEN EXISTS (SELECT 1 FROM curriculum_block WHERE id = NEW.block_id AND grade = NEW.grade AND semester = NEW.semester)
BEGIN SELECT RAISE(ABORT, 'exam: a line''s place that is the school''s'); END;
CREATE TRIGGER line_block_same_as_school_update BEFORE UPDATE OF block_id, grade, semester ON line_block
WHEN EXISTS (SELECT 1 FROM curriculum_block WHERE id = NEW.block_id AND grade = NEW.grade AND semester = NEW.semester)
BEGIN SELECT RAISE(ABORT, 'exam: a line''s place that is the school''s'); END;
CREATE TRIGGER line_block_of_the_curriculum BEFORE INSERT ON line_block
WHEN NOT EXISTS (SELECT 1 FROM line l JOIN curriculum_block b ON b.curriculum_id = l.curriculum_id WHERE l.id = NEW.line_id AND b.id = NEW.block_id)
BEGIN SELECT RAISE(ABORT, 'exam: a block of another curriculum'); END;
DROP TRIGGER class_block_school_moved_there;
CREATE TRIGGER line_block_school_moved_there AFTER UPDATE OF grade, semester ON curriculum_block
BEGIN DELETE FROM line_block WHERE block_id = NEW.id AND grade = NEW.grade AND semester = NEW.semester; END;

-- A competence as a line holds it. The columns are those `competence` had.
CREATE TABLE line_competence (
  line_id INTEGER NOT NULL REFERENCES line (id) ON DELETE CASCADE,
  competence_id INTEGER NOT NULL REFERENCES competence (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  name TEXT NOT NULL COLLATE NOCASE CHECK (length(trim(name)) BETWEEN 1 AND 80),
  description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 1000),
  semester INTEGER CHECK (semester IS NULL OR semester IN (1, 2)),
  grade INTEGER CHECK (grade IS NULL OR grade BETWEEN 1 AND 9),
  legal_id INTEGER REFERENCES legal_competence (id) ON DELETE SET NULL,
  written_at TEXT,
  written_by TEXT,
  written_via TEXT,
  PRIMARY KEY (line_id, competence_id)
);
CREATE UNIQUE INDEX line_competence_name ON line_competence (line_id, name);
CREATE INDEX line_competence_competence ON line_competence (competence_id);
CREATE INDEX line_competence_legal ON line_competence (legal_id);

-- A block covers a competence, in a line. Gone with the line, the block, and
-- with the competence once the line holds it no more.
CREATE TABLE line_block_competence (
  line_id INTEGER NOT NULL REFERENCES line (id) ON DELETE CASCADE,
  block_id INTEGER NOT NULL REFERENCES curriculum_block (id) ON DELETE CASCADE,
  competence_id INTEGER NOT NULL,
  PRIMARY KEY (line_id, block_id, competence_id),
  FOREIGN KEY (line_id, competence_id) REFERENCES line_competence (line_id, competence_id) ON DELETE CASCADE
);
CREATE INDEX line_block_competence_block ON line_block_competence (block_id);
CREATE INDEX line_block_competence_competence ON line_block_competence (line_id, competence_id);
CREATE TRIGGER line_block_competence_of_the_curriculum BEFORE INSERT ON line_block_competence
WHEN NOT EXISTS (SELECT 1 FROM line l JOIN curriculum_block b ON b.curriculum_id = l.curriculum_id WHERE l.id = NEW.line_id AND b.id = NEW.block_id)
BEGIN SELECT RAISE(ABORT, 'exam: a block of another curriculum'); END;

-- The line a class over its years follows in a curriculum: a teachers' line,
-- or its own copy.
CREATE TABLE class_line (
  letters TEXT NOT NULL CHECK (length(letters) BETWEEN 1 AND 31),
  entry INTEGER NOT NULL,
  curriculum_id INTEGER NOT NULL REFERENCES curriculum (id) ON DELETE CASCADE,
  line_id INTEGER NOT NULL REFERENCES line (id) ON DELETE CASCADE,
  by TEXT,
  at TEXT NOT NULL,
  PRIMARY KEY (letters, entry, curriculum_id)
);
CREATE INDEX class_line_line ON class_line (line_id);
CREATE TRIGGER class_line_of_the_class_insert BEFORE INSERT ON class_line
WHEN NOT EXISTS (SELECT 1 FROM line WHERE id = NEW.line_id AND curriculum_id = NEW.curriculum_id AND (name IS NOT NULL OR (class_letters = NEW.letters AND class_entry = NEW.entry)))
BEGIN SELECT RAISE(ABORT, 'exam: a line of another curriculum or class'); END;
CREATE TRIGGER class_line_of_the_class_update BEFORE UPDATE ON class_line
WHEN NOT EXISTS (SELECT 1 FROM line WHERE id = NEW.line_id AND curriculum_id = NEW.curriculum_id AND (name IS NOT NULL OR (class_letters = NEW.letters AND class_entry = NEW.entry)))
BEGIN SELECT RAISE(ABORT, 'exam: a line of another curriculum or class'); END;

-- ------------------------------------------------------------ carried over

-- The school's competences become the line `Standard`, the default line.
INSERT INTO line (curriculum_id, name, created_at)
  SELECT DISTINCT curriculum_id, 'Standard', strftime('%Y-%m-%dT%H:%M:%fZ', 'now') FROM competence WHERE class_letters IS NULL ORDER BY curriculum_id;
UPDATE curriculum SET default_line_id = (SELECT id FROM line WHERE curriculum_id = curriculum.id AND name = 'Standard')
  WHERE EXISTS (SELECT 1 FROM line WHERE curriculum_id = curriculum.id AND name = 'Standard');

INSERT INTO line_competence (line_id, competence_id, position, name, description, semester, grade, legal_id, written_at, written_by, written_via)
  SELECT l.id, c.id, c.position, c.name, c.description, c.semester, c.grade, c.legal_id, c.written_at, c.written_by, c.written_via
    FROM competence c JOIN line l ON l.curriculum_id = c.curriculum_id AND l.name = 'Standard'
   WHERE c.class_letters IS NULL;

-- A block covers what was ticked on one of its pages, or on one of its online
-- tests itself. What an online test derives from the pages of its units is not
-- stored and gives no link: those pages give their own block one.
INSERT OR IGNORE INTO line_block_competence (line_id, block_id, competence_id)
  SELECT l.id, i.block_id, t.competence_id
    FROM curriculum_item i
    JOIN curriculum_block b ON b.id = i.block_id
    JOIN competence_page t ON t.curriculum_id = b.curriculum_id AND t.path = i.path
    JOIN line l ON l.curriculum_id = b.curriculum_id AND l.name = 'Standard'
    JOIN line_competence h ON h.line_id = l.id AND h.competence_id = t.competence_id;
INSERT OR IGNORE INTO line_block_competence (line_id, block_id, competence_id)
  SELECT l.id, i.block_id, t.competence_id
    FROM curriculum_item i
    JOIN curriculum_block b ON b.id = i.block_id
    JOIN competence_setup t ON t.setup_id = i.setup_id
    JOIN line l ON l.curriculum_id = b.curriculum_id AND l.name = 'Standard'
    JOIN line_competence h ON h.line_id = l.id AND h.competence_id = t.competence_id
   WHERE i.path IS NULL;

-- The ticks with their line: every one that is there is the school's, and so
-- of `Standard`.
CREATE TABLE new_competence_page (
  line_id INTEGER NOT NULL REFERENCES line (id) ON DELETE CASCADE,
  competence_id INTEGER NOT NULL,
  curriculum_id INTEGER NOT NULL REFERENCES curriculum (id) ON DELETE CASCADE,
  path TEXT NOT NULL,
  PRIMARY KEY (line_id, competence_id, path),
  FOREIGN KEY (line_id, competence_id) REFERENCES line_competence (line_id, competence_id) ON DELETE CASCADE
);
INSERT INTO new_competence_page (line_id, competence_id, curriculum_id, path)
  SELECT h.line_id, t.competence_id, t.curriculum_id, t.path
    FROM competence_page t
    JOIN line l ON l.curriculum_id = t.curriculum_id AND l.name = 'Standard'
    JOIN line_competence h ON h.line_id = l.id AND h.competence_id = t.competence_id;
CREATE TABLE new_competence_setup (
  line_id INTEGER NOT NULL REFERENCES line (id) ON DELETE CASCADE,
  competence_id INTEGER NOT NULL,
  setup_id INTEGER NOT NULL REFERENCES planned_setup (id) ON DELETE CASCADE,
  PRIMARY KEY (line_id, competence_id, setup_id),
  FOREIGN KEY (line_id, competence_id) REFERENCES line_competence (line_id, competence_id) ON DELETE CASCADE
);
INSERT INTO new_competence_setup (line_id, competence_id, setup_id)
  SELECT h.line_id, t.competence_id, t.setup_id
    FROM competence_setup t
    JOIN planned_setup s ON s.id = t.setup_id
    JOIN line l ON l.curriculum_id = s.curriculum_id AND l.name = 'Standard'
    JOIN line_competence h ON h.line_id = l.id AND h.competence_id = t.competence_id;

-- Each class that held something of its own in a curriculum is planned for
-- itself there: a copy of `Standard`, or an empty one where the curriculum has
-- no line, cut loose now.
INSERT INTO line (curriculum_id, class_letters, class_entry, copied_from, copied_from_name, cut_at, created_at)
  SELECT u.curriculum_id, u.letters, u.entry, cu.default_line_id, CASE WHEN cu.default_line_id IS NOT NULL THEN 'Standard' END,
         strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    FROM (SELECT b.curriculum_id, t.letters, t.entry FROM class_block t JOIN curriculum_block b ON b.id = t.block_id
          UNION SELECT c.curriculum_id, t.letters, t.entry FROM class_competence t JOIN competence c ON c.id = t.competence_id
          UNION SELECT curriculum_id, class_letters, class_entry FROM competence WHERE class_letters IS NOT NULL) u
    JOIN curriculum cu ON cu.id = u.curriculum_id
   ORDER BY u.curriculum_id, u.letters, u.entry;

-- The school's competences as the class words them, without those it struck.
INSERT INTO line_competence (line_id, competence_id, position, name, description, semester, grade, legal_id, written_at, written_by, written_via)
  SELECT k.id, c.id, c.position, COALESCE(t.name, c.name), COALESCE(t.description, c.description), c.semester, c.grade, c.legal_id, c.written_at, c.written_by, c.written_via
    FROM line k
    JOIN competence c ON c.curriculum_id = k.curriculum_id AND c.class_letters IS NULL
    LEFT JOIN class_competence t ON t.competence_id = c.id AND t.letters = k.class_letters AND t.entry = k.class_entry
   WHERE k.class_letters IS NOT NULL AND COALESCE(t.struck, 0) = 0;
-- The class's own, after the school's of their legal competence as before.
INSERT INTO line_competence (line_id, competence_id, position, name, description, semester, grade, legal_id, written_at, written_by, written_via)
  SELECT k.id, c.id, 1000000 + c.position, c.name, c.description, c.semester, c.grade, c.legal_id, c.written_at, c.written_by, c.written_via
    FROM line k
    JOIN competence c ON c.curriculum_id = k.curriculum_id AND c.class_letters = k.class_letters AND c.class_entry = k.class_entry
   WHERE k.class_letters IS NOT NULL;

-- Its places, and the links and ticks of `Standard` for what the copy holds.
INSERT INTO line_block (line_id, block_id, grade, semester, by, at)
  SELECT k.id, t.block_id, t.grade, t.semester, t.by, t.at
    FROM class_block t
    JOIN curriculum_block b ON b.id = t.block_id
    JOIN line k ON k.curriculum_id = b.curriculum_id AND k.class_letters = t.letters AND k.class_entry = t.entry;
INSERT INTO line_block_competence (line_id, block_id, competence_id)
  SELECT k.id, t.block_id, t.competence_id
    FROM line k
    JOIN line_block_competence t ON t.line_id = k.copied_from
    JOIN line_competence h ON h.line_id = k.id AND h.competence_id = t.competence_id
   WHERE k.class_letters IS NOT NULL;
INSERT INTO new_competence_page (line_id, competence_id, curriculum_id, path)
  SELECT k.id, t.competence_id, t.curriculum_id, t.path
    FROM line k
    JOIN new_competence_page t ON t.line_id = k.copied_from
    JOIN line_competence h ON h.line_id = k.id AND h.competence_id = t.competence_id
   WHERE k.class_letters IS NOT NULL;
INSERT INTO new_competence_setup (line_id, competence_id, setup_id)
  SELECT k.id, t.competence_id, t.setup_id
    FROM line k
    JOIN new_competence_setup t ON t.line_id = k.copied_from
    JOIN line_competence h ON h.line_id = k.id AND h.competence_id = t.competence_id
   WHERE k.class_letters IS NOT NULL;
INSERT INTO class_line (letters, entry, curriculum_id, line_id, at)
  SELECT class_letters, class_entry, curriculum_id, id, cut_at FROM line WHERE class_letters IS NOT NULL;

-- ------------------------------------------------------------- what goes

DROP TABLE class_block;
DROP TABLE class_competence;

-- The ticks' tables under their names again. A rename checks every trigger of
-- the schema and would refuse while a name is missing, so it runs in the
-- legacy mode, as in 062.
DROP TABLE competence_page;
DROP TABLE competence_setup;
PRAGMA legacy_alter_table = ON;
ALTER TABLE new_competence_page RENAME TO competence_page;
ALTER TABLE new_competence_setup RENAME TO competence_setup;
PRAGMA legacy_alter_table = OFF;
CREATE INDEX competence_page_path ON competence_page (curriculum_id, path, line_id, competence_id);
CREATE INDEX competence_page_competence ON competence_page (line_id, competence_id);
CREATE INDEX competence_setup_setup ON competence_setup (setup_id, line_id, competence_id);
CREATE INDEX competence_setup_competence ON competence_setup (line_id, competence_id);
CREATE TRIGGER competence_page_of_the_curriculum BEFORE INSERT ON competence_page
WHEN NOT EXISTS (SELECT 1 FROM line WHERE id = NEW.line_id AND curriculum_id = NEW.curriculum_id)
BEGIN SELECT RAISE(ABORT, 'exam: a tick of another curriculum'); END;
CREATE TRIGGER competence_setup_of_the_curriculum BEFORE INSERT ON competence_setup
WHEN NOT EXISTS (SELECT 1 FROM line l JOIN planned_setup s ON s.curriculum_id = l.curriculum_id WHERE l.id = NEW.line_id AND s.id = NEW.setup_id)
BEGIN SELECT RAISE(ABORT, 'exam: a tick of another curriculum'); END;

-- `competence` as identity alone. Every row keeps its id; the tables that
-- reference it do so by name and are not touched. The runner checks every
-- reference before the commit.
DROP TRIGGER legal_competence_gone_grade;
CREATE TABLE new_competence (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  curriculum_id INTEGER NOT NULL REFERENCES curriculum (id) ON DELETE CASCADE
);
INSERT INTO new_competence (id, curriculum_id) SELECT id, curriculum_id FROM competence;
-- No id is given twice: the new table counts on from where the old one stood.
DELETE FROM sqlite_sequence WHERE name = 'new_competence';
INSERT INTO sqlite_sequence (name, seq) SELECT 'new_competence', seq FROM sqlite_sequence WHERE name = 'competence';
DROP TABLE competence;
PRAGMA legacy_alter_table = ON;
ALTER TABLE new_competence RENAME TO competence;
PRAGMA legacy_alter_table = OFF;
CREATE INDEX competence_curriculum ON competence (curriculum_id);

-- The rules `competence` had for its columns, now on what a line holds.
CREATE TRIGGER line_competence_of_the_curriculum BEFORE INSERT ON line_competence
WHEN NOT EXISTS (SELECT 1 FROM line l JOIN competence c ON c.curriculum_id = l.curriculum_id WHERE l.id = NEW.line_id AND c.id = NEW.competence_id)
BEGIN SELECT RAISE(ABORT, 'exam: a competence of another curriculum'); END;
CREATE TRIGGER line_competence_legal_same_curriculum_insert BEFORE INSERT ON line_competence
WHEN NEW.legal_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM legal_competence g JOIN line l ON l.curriculum_id = g.curriculum_id WHERE g.id = NEW.legal_id AND l.id = NEW.line_id)
BEGIN SELECT RAISE(ABORT, 'exam: legal competence of another curriculum'); END;
CREATE TRIGGER line_competence_legal_same_curriculum_update BEFORE UPDATE OF legal_id, line_id ON line_competence
WHEN NEW.legal_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM legal_competence g JOIN line l ON l.curriculum_id = g.curriculum_id WHERE g.id = NEW.legal_id AND l.id = NEW.line_id)
BEGIN SELECT RAISE(ABORT, 'exam: legal competence of another curriculum'); END;
CREATE TRIGGER line_competence_grade_insert BEFORE INSERT ON line_competence
WHEN NEW.grade IS NULL AND NEW.legal_id IS NULL
BEGIN SELECT RAISE(ABORT, 'exam: competence without a grade'); END;
CREATE TRIGGER line_competence_grade_update BEFORE UPDATE OF grade, legal_id ON line_competence
WHEN NEW.grade IS NULL AND NEW.legal_id IS NULL
BEGIN SELECT RAISE(ABORT, 'exam: competence without a grade'); END;
-- A legal competence that goes leaves its competences without one (063): each
-- that followed it keeps the grade it was taught in as its own.
CREATE TRIGGER legal_competence_gone_grade BEFORE DELETE ON legal_competence
BEGIN UPDATE line_competence SET grade = COALESCE(OLD.taught_grade, OLD.grade) WHERE legal_id = OLD.id AND grade IS NULL; END;
-- A competence no line holds any more is none: its identity goes, and with it
-- the ticks of gradebook columns and results that name it.
CREATE TRIGGER line_competence_last_holder AFTER DELETE ON line_competence
WHEN NOT EXISTS (SELECT 1 FROM line_competence WHERE competence_id = OLD.competence_id)
BEGIN DELETE FROM competence WHERE id = OLD.competence_id; END;
