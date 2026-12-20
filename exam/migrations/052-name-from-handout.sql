-- A homework's or project's name may follow its handout (`gradebook-sheet`,
-- handout-named-bricks design D1).
--
--   assessment.name_from_handout  1 while the column's name follows its
--                                 handout's title: set by a homework or project
--                                 added or renamed with an empty name, cleared
--                                 by a typed one. `name` keeps the name every
--                                 reader shows; `exam/handout-title.js`
--                                 rewrites it whenever the handout changes.
--
-- Every existing column keeps its name and counts as typed (0). Other kinds
-- never set the flag.

ALTER TABLE assessment ADD COLUMN name_from_handout INTEGER NOT NULL DEFAULT 0 CHECK (name_from_handout IN (0, 1));
