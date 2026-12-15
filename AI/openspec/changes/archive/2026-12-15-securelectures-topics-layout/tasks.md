## 1. Mapping (decide before anything moves)

- [x] 1.1 Pull the current state (`git fetch` in safeLearn; let the Nextcloud client finish syncing). Inventory every `.md` file under `presentations/`, `technologies/`, `exercises/` and `handouts/`. Verify that the count matches a `find` of those folders.
- [x] 1.2 Draft `mapping.md` in this change folder as described in design D1/D2: old path, new path, year (`POSE 3`/`WMC 4`/`WMC 5`), topic, `NN`, kind, remark. Number by the order in `lesson-plans/`, `4-WMC-forcast`, `5-WMC-forcast` and `archive/25-26 - 4AHIF - WS/SS`. Put a test that covers several topics on its last unit's topic, and put material taught in more than one year where it is taught first. Mark class issues as "→ class folder" (D4) and the four meta files as "→ topics/" (D3). Verify that every file from 1.1 has exactly one row.
- [x] 1.3 List every duplicate or old version in the table with the remark "decide: keep / drop → archive/topics/". Candidates: `Quarkus/2026_27` JPA decks vs `JPA - … (1)-(4)`, `Containers & k8s/2026_27` vs `Docker.md`/`k8s - …`, `IoT & Messaging/2026_27` vs the old IoT/MQTT decks, `(old)` Android decks, `Maven and Gradle`/`Java Maven and Gradle`/`Maven`, `JUnit & REST-assured` vs `Quarkus - Testing with JUnit and REST Assured`, `Keycloak.md` vs `Keycloak - Fundamentals`, `Application Security And SSL` vs `Application Security - Web and Transport`, `Scrum & Kanban in Everyday Learning`, `LLMs*`. Verify that every candidate has a remark.
- [x] 1.4 Gerald reviews and edits `mapping.md` and decides every duplicate. Verify that he approves explicitly and that no row is left with "decide".
- [x] 1.5 Check the approved table mechanically: new basenames unique across the whole share, no forbidden characters (`# ^ [ ] |`), two-digit `NN`, kind from {PRES, TECH, EXE, HW, MTST, STST, PROJ}. Verify that the check reports nothing.

## 2. Code out of the share

- [x] 2.1 Create the public repository `HTL-LEO-WMC/pose3-java-exercises` with a Java/Maven/IDE `.gitignore` and a README listing the exercises and the branch convention (D5). Verify that `gh repo view` shows it public with default branch `main`.
- [x] 2.2 Copy each `exercises/POSE3OO/Ex - <X>/code` to `<slug>/` on `main` (README-only folders for Advanced Concurrency, JDBC and Networking), commit, and push. Branch `final-code` from it, copy each `final-code/` over the same folder, commit, and push. Verify that each exercise's folder contents equal the source per branch (`diff -r` against a fresh clone of each branch).
- [x] 2.3 Replace `<STARTER-REPO-URL>` in the POSE decks with the folder URL, and point each "`final-code` branch" sentence at the same folder on branch `final-code`. Verify that `grep -r STARTER-REPO-URL` over the share finds nothing (36 today) and that one deck renders with a working link on htl.dev.
  - 2026-12-15: all 19 decks rewritten (15 POSE, 4 JPA), grep finds nothing, also on the server. Open: look at one deck on htl.dev.
  - 2026-12-15, isolated local instance (same app version, copy of the share, teacher view): `Java (02) Essentials 1 (EXE)` renders as page and as deck with its repository link; every `HTL-LEO-WMC` link in `TOPICS/` answers (three `test-*` repositories are private and answer 404 to anyone outside the org). Confirmed on htl.dev by Gerald on 2026-12-15.
- [x] 2.4 Diff `presentations/Security & Keycloak/EX - Keycloak - Quarkus Security/security-demo` against `ex-keycloak-quarkus-security` and commit anything only the share has (D6). Verify that the diff is empty afterwards.
- [x] 2.5 Create `HTL-LEO-WMC/ex-iot-node-red-home-assistant` from the setup folder (without the PNGs), move `nrha-*.png` to `assets/`, and link the repository from the deck. Verify that the deck shows its images on htl.dev and that the repository holds `docker-compose.yml`.
  - 2026-12-15: repository created, PNGs in `assets/`, deck linked. Open: look at the deck on htl.dev.
  - 2026-12-15, isolated local instance (same app version, copy of the share, teacher view): the deck renders as page and as deck, all five `nrha-*.png` load. Confirmed on htl.dev by Gerald on 2026-12-15.
- [x] 2.6 Delete all `code/`, `final-code/`, `security-demo/` and the Node-RED setup folder from the share. Verify that `find` lists no directory below `exercises/` or `presentations/` other than topic folders holding only `.md` files.
  - 2026-12-15: done, the three IoT code folders included (now `HTL-LEO-WMC/ex-iot-mqtt`, see D6).

## 3. Prepare the move

- [x] 3.1 Write the one-off script in the scratch folder (D7): checks, renames, link rewrite for `[[X]]`, `[[X|a]]`, `[[X\|a]]`, `[[X#h]]`, `![[X]]` and path-qualified `[[folder/…/X…]]`, plus generation of `db-update.sql`. Verify it against a copy of the share in the scratch folder: after the run, the link check (4.2) on the copy reports nothing new.
  - Script and SQL are kept in `~/backups/topics-move/` (scratch is wiped), full share backup in `~/backups/secureLectures-pre-topics-2026-12-15.tar.gz`.
- [x] 3.2 Take the dead-link baseline of the current share (every `[[…]]`/`![[…]]` whose basename does not exist). Verify that the baseline file is written and its count is noted.
  - 50 distinct dead links (72 in total) on 2026-12-15. Take it again right before the run, the share keeps changing.
- [x] 3.3 On babylon5, list the stored handout paths (`SELECT handout_a, handout_b FROM test`, `SELECT path FROM project_handout`, `SELECT path FROM homework_handout`, and any newer path column found by grepping `exam/migrations/`). Check every path against the mapping. Verify that each stored path either appears in the mapping or lies outside the moved folders.
- [x] 3.4 Send the mail to Franz (structure, rules, date of the move, Obsidian closed that evening). Pick an evening without a sitting or homework deadline (`get_sitting_state`, gradebook). Verify that the date is agreed.
  - 2026-12-15: waived by Gerald, the move ran the same morning without a mail. No sitting was planned.
  - 2026-12-15: no sitting is planned. Proposed: an evening in the Christmas holidays (due dates around it: AlpinNetz 2027-01-11, homework 2 of 4AHIF and 5BHIF 2027-01-12).

## 4. Move

- [x] 4.1 Close Obsidian on every machine, take the DB backup with `sqlite3 exam.sqlite ".backup exam-<date>-pre-topics.sqlite"`, and run the script with `--dry-run`. Gerald looks over the output. Verify that the renames and link counts match the mapping.
  - 2026-12-15: share archive and DB copy (`exam-backups/pre-topics-2026-12-15.sqlite`) taken; dry run 207 files, 1595 links in 144 files. Obsidian stayed open on one machine, on Gerald's word.
- [x] 4.2 Real run, then wait until the Nextcloud client reports the share as synced. Run the link check. Verify that the result equals the baseline from 3.2 minus links that the move fixed, with no new dead link.
  - 2026-12-15: all 946 files identical on the server by checksum; 50 dead links before and after, the same ones.
- [x] 4.3 Apply `db-update.sql` on babylon5. Verify that the query from 3.3 now finds every stored path in the share.
  - 2026-12-15: all 10 stored paths exist in the corpus, integrity check ok.
- [x] 4.4 Remove the emptied `presentations/`, `technologies/`, `exercises/` and `handouts/`. Verify that they are gone in the share and in the nav tree on htl.dev.
  - 2026-12-15: gone in the share and on the server, `index.md` rewritten.
  - Also rewrite the folder table in `index.md`: it describes the old folders.

## 5. Verification

- [x] 5.1 On htl.dev as teacher, open the current offline tests' handouts (Test 1a 4AHIF, Test 1 5BHIF, Test 1a 3BHIF), the project handouts and the homework handouts in their dialogs. Verify that no path shows red and the previews render.
  - 2026-12-15: every handout and the AlpinNetz project resolve on htl.dev (checked over MCP). Open: look at the previews in the browser.
  - 2026-12-15, isolated local instance (same app version, copy of the share, teacher view): all handout pages (tests, homework, AlpinNetz) render; on htl.dev all test and project paths resolve again over MCP. Not covered: the dialogs with their previews, which need the exam module. Confirmed on htl.dev by Gerald on 2026-12-15.
- [x] 5.2 Open the forecasts, one class plan per class, a lesson plan and `archive/25-26 - 4AHIF - WS`, and click a sample of links. Verify that every clicked link opens the renamed page.
  - 2026-12-15: all links checked by script. Open: click a few in the browser.
  - 2026-12-15, isolated local instance (same app version, copy of the share, teacher view): both forecasts, six class plans, three lesson plans and the 4AHIF archive page: every internal link answers, 45 sampled links clicked, each opened the renamed page. Confirmed on htl.dev by Gerald on 2026-12-15.
- [x] 5.3 Report the `topics/` files that no lesson plan links (input for the follow-up, see design Non-Goals). Verify that the list is handed to Gerald.
  - 2026-12-15: 96 of 186 files, list in `~/backups/topics-move/unplanned.txt`.
- [x] 5.4 Add the backlog entry "generate-* skills: name outputs per an instance-defined pattern" to `AI/open-proposals.md`. Verify that it is there.
  - 2026-12-15: done.

## 6. Follow-up

- [x] 6.1 Rename the root folder to `TOPICS/` and `archive/topics/` to `archive/TOPICS/` (wherever this change says `topics/`), with `index.md` and the stored handout paths. Verify that every stored path exists and all files are unchanged.
  - 2026-12-15: 190 files identical on the server, 7 stored paths rewritten, integrity check ok; DB copy `exam-backups/pre-topics-caps-2026-12-15.sqlite`.
