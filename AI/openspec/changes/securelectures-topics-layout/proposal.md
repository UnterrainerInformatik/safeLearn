## Why

In the secureLectures corpus (the Nextcloud share), the material of one topic is spread over seven folders: `presentations/`, `technologies/`, `exercises/`, and `handouts/` with `homework/`, `tests/`, `quickies/` and `projects/`. To plan a topic, the teacher has to search all of them. A JPA unit has its deck in `presentations/Quarkus/`, its exercise in `exercises/WMC/`, its homework in `handouts/homework/WMC/4. Klasse/` and its project in `handouts/projects/`. On top of that, 21 POSE exercises keep their starter and final code (`code/`, `final-code/`) inside the share, although code belongs in the GitHub org `HTL-LEO-WMC`, where the WMC exercises already live.

Gerald decided on 2026-12-14:
- **One folder, split by year, no topic subfolders.** Everything moves into `topics/`, which replaces `presentations/`, with one flat folder per year: `POSE 3/`, `WMC 4/` and `WMC 5/`. The topic is carried by the file name and not by a folder. The teaching order stays in the lesson plans (`lesson-plans/`).
- **Name pattern `<Topic> (NN) <Title> (<KIND>)`.** `NN` is two digits and counts the learning unit within the topic. It is shared by all kinds, so a unit's deck, exercise and homework stand side by side. The kinds are PRES (presentation), TECH (technology short presentation), EXE (exercise), HW (homework), MTST (test), STST (short test, "Quickie") and PROJ (project). ROUT (learning route) is reserved for later.
- **A test covering several topics** goes to the topic of the last unit it covers.
- **Material taught in more than one year** lives in the year where it is taught first.
- **Only templates** move into `topics/`. Dated issues for one class (e.g. `Test 1a - 4AHIF - 2026-11-30 - …`, `Hausübung 2 - 5BHIF - …`) move into that class's folder.
- **Duplicates and old versions** (e.g. `Quarkus/2026_27/` next to `JPA - Basics (1)`, `(old)` decks) are decided case by case.
- **No code in the share.** All POSE exercises go into one repository in `HTL-LEO-WMC`. The other code folders go into the org as well.

## What Changes

- **Code out of the share.**
  - The 21 POSE 3 exercise code folders move into one new public repository `HTL-LEO-WMC/pose3-java-exercises`, one folder per exercise. `main` holds the starter code and the branch `final-code` the end state.
  - The decks' 36 `<STARTER-REPO-URL>` placeholders point to it afterwards.
  - `security-demo/` is compared with the existing `ex-keycloak-quarkus-security` and removed.
  - The Node-RED/Home Assistant setup gets its own repository, and its screenshots move to `assets/`.
- **New `topics/` folder.**
  - `presentations/`, `technologies/`, `exercises/` and the templates of `handouts/` are renamed into `topics/POSE 3/`, `topics/WMC 4/` and `topics/WMC 5/` following the name pattern. A mapping table that Gerald reviews comes first.
  - The old folders are removed once they are empty.
- **Class issues to the class folders.** The dated test and homework issues for one class move from `handouts/` into the class folders (`3BHIF/`, `4AHIF/`, `5BHIF/`).
- **Links follow.** Every wiki link and embed in the whole share that names a moved file is rewritten to the new name: forecasts, class plans, lesson plans, `archive/`, `index.md`, the decks themselves, aliases, headings, and escaped pipes in tables. Path-qualified links (`[[presentations/…]]`) become plain basenames.
- **Exam DB follows.** The handout paths stored in `exam.sqlite` on babylon5 (`test.handout_a`, `test.handout_b`, `project_handout.path`, `homework_handout.path`) are rewritten with targeted UPDATEs after a backup.
- **BREAKING for bookmarks.** Students' and teachers' bookmarks and opened nav-tree folders of the old paths no longer resolve.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
None. This is a content and data operation on the secureLectures instance. No behavior of the safeLearn application changes, so the change opts out of specs (`skip_specs: true`).

## Impact

- **secureLectures corpus** (Nextcloud share, `~/nextcloud/secureLectures/` or `/mnt/data/nextcloud/secureLectures/` depending on the machine): about 150 Markdown files are renamed or moved, and links are rewritten across all files.
- **Exam DB** on babylon5: path columns of offline tests, project handouts and homework handouts.
- **GitHub org `HTL-LEO-WMC`**: one new repository for POSE 3, and possibly one for the Node-RED setup.
- **Other people**: Franz Gruber-Leitner (GRULE) edits in the same share, and his homework and test issues move. He is informed beforehand, and Obsidian is closed on every machine during the move.
- **safeLearn code**: none. The migration script is a one-off tool and is not checked into either repository. Only the mapping table stays with the change as a record.
