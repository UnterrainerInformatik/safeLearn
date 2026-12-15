## Context

The decisions are in proposal.md. This design covers how to carry them out without breaking anything that refers to a file by its name or path. Three mechanisms do.

- **Wiki links resolve by basename.** `preReplaceObsidianFileLinks` in `obsidian.js` looks the link up in `mdFilesMap[basename]`. Renaming a file breaks every `[[old name]]`, and moving a file without renaming it breaks only path-qualified links. The share contains several link forms:
  - plain `[[X]]`, aliased `[[X|text]]`, anchored `[[X#heading]]` and embeds `![[X]]`
  - links in Obsidian tables with the pipe escaped as `[[X\|text]]`
  - a few path-qualified ones, e.g. `[[presentations/IoT & Messaging/MQTT - Message Queuing Telemetry Transport\|…]]`

  `archive/25-26 - 4AHIF - WS.md` alone carries 244 links.
- **The exam DB stores corpus paths**, relative to the corpus root: `test.handout_a` and `test.handout_b` (013), `project_handout.path` (034) and `homework_handout.path` (041). A handout whose path no longer resolves is shown in red and served to nobody (`handoutResolves`). The earlier `handouts/` move rewrote 10 such paths by hand.
- **The nav tree sorts with `localeCompare(…, { sensitivity: "base" })`.** That is why `NN` has two digits. With one digit, `(10)` would sort before `(2)`.

There are some basename collisions today: `MQTT - Message Queuing Telemetry Transport.md` (old and `2026_27`), `Scrum & Kanban in Everyday Learning.md` (`presentations/` and `learning-routes/`), and `README.md`/`notes.md` inside code folders. Since topic, number and kind are all part of the new names, the moved files become unique.

## Goals / Non-Goals

**Goals:**
- Zero dead links and zero unresolved handout paths after the move, both checked by a script and not by eye.
- Every step can be reviewed before it runs: the mapping table first, then a dry run of the script showing what changes.
- One evening's work. The share holds no half-migrated state across a teaching day.

**Non-Goals:**
- Renumbering or reordering the lesson plans themselves. They only get their links rewritten. Making them the complete table of contents of `topics/` is a follow-up. The verification step only reports the `topics/` files that no lesson plan links.
- Moving `learning-routes/` (ROUT), `diploma-examination*`, `diploma-thesis/`, `methods/`, `drafts/`, `lesson-plans/`, `teachers/`, `contacts/`, the forecasts or `archive/`.
- Changing the generate-* skills so they produce the new names. That is a separate backlog entry, because the skills are safeLearn core and the name pattern is this instance's convention.
- Keeping display texts in `archive/` at the old names. Links there are rewritten like everywhere else. The new names say more.

## Decisions

**D1 - The mapping table is the single source.** The first step produces `mapping.md` in this change's folder. It has one row per Markdown file to be moved, with these columns: old path, new path, year, topic, number, kind, and remark. The remark is used for duplicates (keep / drop / `archive/topics/`) and for "template or class issue". The script reads only this table. Gerald reviews and edits it, and nothing moves before he approves it. Numbers are derived from the order in the lesson plans, the two forecasts and `archive/25-26 - 4AHIF - WS/SS` (the year the material was created with that class).
*Alternative considered:* deriving the names inside the script by rules. That was rejected because topic cuts and duplicates are judgment calls that Gerald decides case by case.

**D2 - Name pattern details.**
- `<Topic> (NN) <Title> (<KIND>).md`, for example `JPA (01) Basics (PRES).md`.
- The title drops whatever the topic and kind already say: `EX - `, `HW - `, `Test - `, `Quickie - `, the topic prefix such as `Android - ` and the old `(1)` numbering. Variants keep a suffix: `… - Variante A (MTST)` and `… (Gruppe A) (STST)`.
- A topic is a single word or a short phrase that keeps a topic's files together in alphabetical order: Java, Quarkus, JPA, Docker, k8s, Android, Compose, Security, Keycloak, IoT, MQTT, Architecture, Parallelization, …
- Characters that Obsidian links cannot carry (`# ^ [ ] |`) are not allowed in names.

**D3 - Non-topic files in `handouts/`.** `General Instructions.md`, `Teacher Instructions.md`, `quickies/Anleitung.md` and `quickies/_template-quickie.md` move unchanged to the root of `topics/`. They describe kinds, not topics. Once its templates and issues are gone, `handouts/` is removed.

**D4 - Class issues.** A dated issue file goes into the folder of its class under its current name (e.g. `4AHIF/Test 1a - 4AHIF - 2026-11-30 - … (Gruppe A).md`). The two POSE test variants and their `3BHIF` issues follow the same rule. The issue's DB paths are rewritten along with it.

**D5 - POSE code: one repository.**
- The repository is `HTL-LEO-WMC/pose3-java-exercises`. It is public like the other exercise repositories, and its default branch is `main`.
- It has one folder per exercise, named by a kebab slug of the title without the number (e.g. `java-collections/`), so a later renumbering does not move code.
- `main` holds each exercise's `code/` content. On the branch `final-code` each exercise's folder is replaced by its `final-code/` content, not overlaid: in four exercises the starter has files the end state no longer has. An exercise with only `final-code/` (Advanced Concurrency, JDBC, Networking) has a README-only folder on `main`.
- Each deck's `<STARTER-REPO-URL>` becomes the folder's URL on GitHub, `https://github.com/HTL-LEO-WMC/pose3-java-exercises/tree/main/<slug>`. Its "final-code branch" sentence names the same folder on branch `final-code`. A folder URL cannot be cloned, so `git clone <STARTER-REPO-URL> <name>` + `cd <name>` becomes a clone of the repository plus `cd pose3-java-exercises/<slug>`.
- The four JPA decks in `exercises/WMC/` carry the placeholder too. They point to their folders in `wmc4-qaurkus-jpa-exercises`.
- A `.gitignore` for Java/Maven/IDE output is added before the first commit.
- *Precedent:* `wmc4-qaurkus-jpa-exercises` already bundles several exercises in folders. Its branch is called `final_code`, but the new repository uses `final-code`, the name the decks and the generate-exercise skill use.
- *Alternative considered:* one repository per exercise, like the WMC ones. Gerald rejected it.

**D6 - Other code.** `security-demo/` is diffed against `ex-keycloak-quarkus-security`. If it has nothing the repository lacks, it is deleted; otherwise the missing parts are committed there first. The Node-RED/Home Assistant setup (`docker-compose.yml`, `device/`, `homeassistant/`, `mosquitto/`, `nodered/`) becomes `HTL-LEO-WMC/ex-iot-node-red-home-assistant`. Its `nrha-*.png` screenshots move to `assets/`, where the deck's `![[…]]` embeds still resolve by basename. The `qk-*.png` and `kubernetes-lab-overview.png` next to their decks move there as well.

Found during apply and **not decided yet**: three more code folders under `presentations/IoT & Messaging/2026_27/`, next to the decks `IoT - MQTT Application Architecture` (`stack/`, `iot-backend/`), `IoT - Connecting Applications to MQTT` (`broker/`, `java/`, `python/`, `dotnet/`, `web/`) and `IoT - Connecting with Sensors` (`dht11-serial/`).

**D7 - One-off script outside both repositories.**
- The script lives in the session's scratch folder and is not committed. It is a one-time data operation on one instance.
- Inputs: `mapping.md` and the share path.
- Steps:
  1. Check that every old path exists, that every new basename is unique across the whole share, and that no target already exists.
  2. Rename the files. Besides the `.md` files this is one PDF next to GRULE's 3BHIF homework; code is gone by then.
  3. Rewrite links in every `.md` of the share, covering all forms listed in Context.
  4. Write `db-update.sql` with one `UPDATE … WHERE path = '<old>'` per stored path that appears in the mapping.
- `--dry-run` prints the renames and a per-file count of rewritten links, and changes nothing.
- *Alternative considered:* moving the files in Obsidian, which updates links itself. That was rejected: it takes about 150 manual renames, covers neither the DB nor escaped table links reliably, and cannot be checked as a dry run.

**D8 - Verification is mechanical.**
- After the run, a link check lists every `[[…]]`/`![[…]]` in the share whose basename does not exist. It must be empty, except for links that were already dead before; those are listed in a baseline taken before the run.
- A query lists every stored handout path that does not exist in the share. It must be empty.
- On htl.dev, the teacher views of the current offline tests, projects and homework handouts open without a red path.

## Risks / Trade-offs

- [Nextcloud sync conflicts while about 150 files move] → Close Obsidian on every machine, ask Franz not to edit that evening, run the move on one machine, and wait until the client reports the share as synced before touching the DB.
- [The app serves dead handout paths between the file move and the DB update] → Run the UPDATEs right after the sync settles, in the evening without a sitting or an open homework deadline. Check `get_sitting_state`/the gradebook beforehand.
- [A link form the rewrite misses] → The baseline-diff link check (D8) catches it, and fixes are made by hand.
- [Students lose bookmarks and opened folders] → Accepted. Announce it in class.
- [Duplicates decided wrongly] → Dropped files go to `archive/topics/` instead of being deleted, so they can be brought back. They are deleted for good later.
- [The DB backup is taken while the app writes] → Use `sqlite3 exam.sqlite ".backup …"` (online backup API), not `cp`.

## Migration Plan

1. Mapping draft → Gerald reviews and approves it.
2. POSE code into `pose3-java-exercises`, fix the deck URLs, and remove the code folders. This step can run on its own, before the big move.
3. Inform Franz, close Obsidian everywhere, and take the link baseline and a DB backup.
4. Dry run → review → real run → wait for the sync.
5. DB UPDATEs → verification (D8).
6. Commit the mapping with the change. secureLectures needs no commit, because the corpus lives in Nextcloud.

**Rollback:** The mapping can be reversed. Running the script with the table's columns swapped restores names and links, and the DB backup restores the paths. Nextcloud's file versions are a further fallback for single files.
