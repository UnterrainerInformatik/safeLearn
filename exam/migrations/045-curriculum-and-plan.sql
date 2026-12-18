-- Curricula and the lesson plans of courses (`curriculum`, `lesson-plan`,
-- curriculum-and-lesson-plan design D1, D2).
--
-- A curriculum belongs to no school year: three plain tables, no closed-year
-- triggers.
--
--   curriculum        a named list of what is taught, "WMC 4"
--   curriculum_block  a block of the first or second semester, in its order
--   curriculum_item   an item of a block, in its order:
--                     page     a corpus page by its path, `text` its note
--                     text     a line of text in `text`
--                     divider  nothing; separates two topic areas
--
-- A course may use one curriculum (`course.curriculum_id`, cleared when the
-- curriculum is deleted) and name one corpus page as its info page
-- (`course.info_page`), shown below the students' plan.
--
-- A plan is stored on dates and periods, never as a sequence (design D2):
--
--   plan_entry  an entry of the dated lesson `date`, `period`, in its order
--               `position`: a page (`path`, with its note in `text`) or a
--               text (`text` alone). With `period` NULL it is a note of the
--               week whose Monday is `date`. `item_id` names the curriculum
--               item it was made from; `continued` marks a continuation.
--   plan_held   a dated lesson marked as held, with who marked it and when
--
-- A lesson is not a row: an entry survives its lesson being cancelled,
-- unticked or its period no longer configured. Both tables are part of the
-- year's record of their course and get the closed-year triggers of
-- 010-year-change.sql through `course_id`. Only adds; nothing existing reads
-- them, and every course starts without curriculum, info page and entries.
--
-- `course.curriculum_id` and `plan_entry.item_id` carry no foreign key: a
-- curriculum stays editable after a year is closed, and `ON DELETE SET NULL`
-- would be refused by the closed year's triggers. `exam/curriculum.js` clears
-- them in open years when a curriculum or an item goes; in a closed year they
-- may name what is gone, which reads as none. The ids of curricula and items
-- are never reused (AUTOINCREMENT), so such a name never points at another.

CREATE TABLE curriculum (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (length(trim(name)) BETWEEN 1 AND 80)
);

CREATE TABLE curriculum_block (
  id INTEGER PRIMARY KEY,
  curriculum_id INTEGER NOT NULL REFERENCES curriculum (id) ON DELETE CASCADE,
  semester INTEGER NOT NULL CHECK (semester IN (1, 2)),
  position INTEGER NOT NULL CHECK (position >= 0),
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 80)
);
CREATE INDEX curriculum_block_curriculum ON curriculum_block (curriculum_id, semester, position);

CREATE TABLE curriculum_item (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  block_id INTEGER NOT NULL REFERENCES curriculum_block (id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position >= 0),
  kind TEXT NOT NULL CHECK (kind IN ('page', 'text', 'divider')),
  path TEXT CHECK (path IS NULL OR path <> ''),
  text TEXT CHECK (text IS NULL OR length(text) BETWEEN 1 AND 200),
  CHECK ((kind = 'page') = (path IS NOT NULL)),
  CHECK (kind <> 'text' OR text IS NOT NULL),
  CHECK (kind <> 'divider' OR text IS NULL)
);
CREATE INDEX curriculum_item_block ON curriculum_item (block_id, position);
-- The references page looks for stored paths that no longer resolve.
CREATE INDEX curriculum_item_path ON curriculum_item (path);

ALTER TABLE course ADD COLUMN curriculum_id INTEGER;
ALTER TABLE course ADD COLUMN info_page TEXT CHECK (info_page IS NULL OR info_page <> '');

CREATE TABLE plan_entry (
  id INTEGER PRIMARY KEY,
  course_id INTEGER NOT NULL REFERENCES course (id) ON DELETE CASCADE,
  date TEXT NOT NULL CHECK (date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  period INTEGER CHECK (period IS NULL OR period >= 0),
  position INTEGER NOT NULL CHECK (position >= 0),
  path TEXT CHECK (path IS NULL OR path <> ''),
  text TEXT CHECK (text IS NULL OR length(text) BETWEEN 1 AND 200),
  item_id INTEGER,
  continued INTEGER NOT NULL DEFAULT 0 CHECK (continued IN (0, 1)),
  CHECK (path IS NOT NULL OR text IS NOT NULL),
  CHECK (period IS NOT NULL OR path IS NULL)
);
CREATE INDEX plan_entry_course ON plan_entry (course_id, date, period, position);
CREATE INDEX plan_entry_path ON plan_entry (path);
CREATE INDEX plan_entry_item ON plan_entry (item_id);

CREATE TABLE plan_held (
  course_id INTEGER NOT NULL REFERENCES course (id) ON DELETE CASCADE,
  date TEXT NOT NULL CHECK (date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  period INTEGER NOT NULL CHECK (period >= 0),
  username TEXT NOT NULL CHECK (length(username) BETWEEN 1 AND 256),
  marked_at TEXT NOT NULL,
  PRIMARY KEY (course_id, date, period)
);

-- The year: through `course_id` (course, class).
CREATE TRIGGER plan_entry_closed_year_insert BEFORE INSERT ON plan_entry
WHEN EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = NEW.course_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER plan_entry_closed_year_update BEFORE UPDATE ON plan_entry
WHEN EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id IN (OLD.course_id, NEW.course_id) AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER plan_entry_closed_year_delete BEFORE DELETE ON plan_entry
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = OLD.course_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;

CREATE TRIGGER plan_held_closed_year_insert BEFORE INSERT ON plan_held
WHEN EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = NEW.course_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER plan_held_closed_year_update BEFORE UPDATE ON plan_held
WHEN EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id IN (OLD.course_id, NEW.course_id) AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
CREATE TRIGGER plan_held_closed_year_delete BEFORE DELETE ON plan_held
WHEN NOT EXISTS (SELECT 1 FROM purge_in_progress)
  AND EXISTS (SELECT 1 FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.id = OLD.course_id AND y.closed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'exam: school year closed'); END;
