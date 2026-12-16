## Why

Since 2026-12-15 the secureLectures corpus keeps its material flat in `TOPICS/POSE 3`, `TOPICS/WMC 4` and `TOPICS/WMC 5`, with the topic as the first word of every file name (`JPA (04) Queries (PRES).md`). In the navigation tree that is a list of 99 entries for `WMC 4` alone, with `JPA` written 26 times.

Gerald decided on 2026-12-16 to reverse the "no topic subfolders" decision of 2026-12-14: a topic becomes a folder, and the file name keeps only position, title and kind. safeLearn's name pattern and navigation tree for this come with the change `nav-name-parser-and-references`, which has to be on htl.dev first.

## What Changes

- **Topic folders.** Every page in `TOPICS/<year>/` moves into a folder named after its topic and loses the topic in its name: `TOPICS/WMC 4/JPA (04) Queries (PRES).md` becomes `TOPICS/WMC 4/JPA/(04) Queries (PRES).md`. That is 186 pages in 20 topic folders (3 in `POSE 3`, 8 in `WMC 4`, 9 in `WMC 5`). A topic taught in two years (`Diagrams`) has a folder in each.
- **Optional position on a topic folder.** A folder can be named `(01) Quarkus` to stand in teaching order. Gerald sets these in the mapping table; a folder he leaves without one is sorted by name.
- **Links follow, the way Obsidian writes them.** A link to a page whose new file name is unique in the share becomes the plain file name. A link to a page whose new file name exists more than once becomes the full path from the share's root (`[[TOPICS/WMC 4/JPA/(01) Basics (PRES)]]`). Four names clash today: `(01) Basics (PRES)`, `(01) Fundamentals (PRES)` and the two `(01) Crossword Puzzle … (PRES)`. 169 of the moved pages are linked, from files all over the share.
- **Exam DB follows.** The handout paths stored in `exam.sqlite` on babylon5 are rewritten with targeted UPDATEs after a backup.
- **Conventions and instance skills.** `CONVENTIONS.md` in the skills share states the new layout, the pattern and the rule for a file name that already exists. `grade-tests` and its template name the old layout and are corrected.
- **BREAKING for bookmarks.** Bookmarks and opened tree folders of the old paths no longer resolve. Per Gerald, path changes need no announcement.

Not moved: the four files directly in `TOPICS/`, the class folders, `archive/`, `lesson-plans/`, `learning-routes/` and everything else outside `TOPICS/<year>/`. They only get their links rewritten.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `skill-distribution`: the secureLectures scenarios of "Core skills follow the instance's conventions" name the topic folders and the new file names.

## Impact

- **secureLectures corpus** (Nextcloud share, `/mnt/data/nextcloud/secureLectures/` or `~/nextcloud/secureLectures/` depending on the machine): 186 pages renamed and moved, links rewritten in up to 307 files.
- **Exam DB** on babylon5: `test.handout_a`, `test.handout_b`, `project_handout.path`, `homework_handout.path`.
- **Skills share** (`secureLectures-skills`): `CONVENTIONS.md`, `grade-tests/SKILL.md`, `grade-tests/beurteilung-vorlage.md`. Live without a deploy.
- **Other people**: Franz Gruber-Leitner edits in the same share; Obsidian has to be closed on every machine while the files move.
- **safeLearn code**: none. The migration script is a one-off tool and is not checked in. The mapping table stays with the change as a record.
- **Depends on** `nav-name-parser-and-references` being deployed on htl.dev: without it the tree shows `(04) Queries (PRES)` as a plain entry, and the References page that verifies this move does not exist.
