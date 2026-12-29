-- The legal competences of a curriculum (`competences`, legal-competences
-- design L1, L6): the regulation's sentences, each a reference for the
-- competences a teacher ticks and assesses.
--
--   legal_competence     a curriculum's legal competences in order: the
--                        regulation's sentence (`description`), its subject
--                        matter, its source, `semester` 1, 2 or NULL for the
--                        whole year; who wrote it last
--   competence.legal_id  the legal competence a competence belongs to, or NULL
--
-- Nothing is ticked on a legal competence. Every competence keeps its id and
-- every tick stays as it is; a legal competence that goes leaves its
-- competences without one.
CREATE TABLE legal_competence (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  curriculum_id INTEGER NOT NULL REFERENCES curriculum (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  name TEXT NOT NULL COLLATE NOCASE,
  description TEXT NOT NULL DEFAULT '',
  subject_matter TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT '',
  semester INTEGER CHECK (semester IS NULL OR semester IN (1, 2)),
  written_at TEXT,
  written_by TEXT,
  written_via TEXT,
  UNIQUE (curriculum_id, name)
);
CREATE INDEX legal_competence_curriculum ON legal_competence (curriculum_id, position);

-- The ids of legal competences start far above those of competences, so an id
-- of the one is never taken for an id of the other where a tick is written.
INSERT INTO sqlite_sequence (name, seq) VALUES ('legal_competence', 100000);

ALTER TABLE competence ADD COLUMN legal_id INTEGER REFERENCES legal_competence (id) ON DELETE SET NULL;
CREATE INDEX competence_legal ON competence (legal_id);

-- Both belong to one curriculum: `exam/competences.js` checks it, these hold
-- against any other writer.
CREATE TRIGGER competence_legal_same_curriculum_insert BEFORE INSERT ON competence
WHEN NEW.legal_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM legal_competence WHERE id = NEW.legal_id AND curriculum_id = NEW.curriculum_id)
BEGIN SELECT RAISE(ABORT, 'exam: legal competence of another curriculum'); END;
CREATE TRIGGER competence_legal_same_curriculum_update BEFORE UPDATE OF legal_id, curriculum_id ON competence
WHEN NEW.legal_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM legal_competence WHERE id = NEW.legal_id AND curriculum_id = NEW.curriculum_id)
BEGIN SELECT RAISE(ABORT, 'exam: legal competence of another curriculum'); END;

-- Every competence there is becomes a pair: a legal competence of its name,
-- description and semester, and the competence itself, linked to it. Names are
-- unique per curriculum on both sides, so the match is exact.
INSERT INTO legal_competence (curriculum_id, position, name, description, semester, written_at, written_by, written_via)
  SELECT curriculum_id, position, name, description, semester, written_at, written_by, written_via FROM competence ORDER BY curriculum_id, position, id;
UPDATE competence SET legal_id = (SELECT l.id FROM legal_competence l WHERE l.curriculum_id = competence.curriculum_id AND l.name = competence.name);
