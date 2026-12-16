## 1. Preconditions

- [ ] 1.1 Confirm that `nav-name-parser-and-references` is deployed on htl.dev: the tree shows kind links for the current names and `/admin/references` opens.
- [x] 1.2 Save the answer of `check_references` on htl.dev as the baseline in the session's scratch folder. Verify that it lists no stored path; if it does, correct those first.

## 2. Mapping

- [x] 2.1 Write the one-off script (design D4) in the session's scratch folder and generate `mapping.md` in this change's folder: old path, new path, topic folder, and an empty position column per topic folder. Verify that it has 186 rows and 20 topic folders, or name the difference.
- [x] 2.2 Gerald reviews `mapping.md`: topic folders, their positions, odd cases. Nothing moves before he approves it.
- [x] 2.3 Run the script with `--dry-run` on the share. Verify that every old path exists, no target exists, and that the names it reports as existing more than once are plausible (today: four).

## 3. Move

- [x] 3.1 Check on htl.dev that no sitting runs and no homework deadline falls into the next hour. Back up `exam.sqlite` on babylon5.
- [x] 3.2 Have Obsidian closed on every machine and the Nextcloud client synced, then run the move and the link rewrite on one machine. Verify with the script's own link check against a link list taken before the run.
- [x] 3.3 Wait until the Nextcloud client reports the share as synced, and verify on the server that `TOPICS/WMC 4/` holds only topic folders.
- [x] 3.4 Apply `db-update.sql` on babylon5 with targeted UPDATEs. Verify the number of changed rows per column against the script's count.

## 4. Verification

- [x] 4.1 Call `check_references` on htl.dev. Verify: the same dead links as the baseline, no ambiguous link, no stored path.
- [ ] 4.2 Look at the tree on htl.dev as teacher and as student, on a desktop and a phone: topic folders with counts, unit rows with kind links, folder positions as set. Open one page of a name that exists twice through a link in a lesson plan.
- [ ] 4.3 Open the share in Obsidian. Verify that a link to a page with a clashing name and one to a unique name both resolve, and that Obsidian offers nothing to update.

## 5. Conventions and skills

- [x] 5.1 Update `CONVENTIONS.md` in the skills share: topic folders, `(NN) <Title> (<KIND>).md`, optional folder positions, the rule for a file name that already exists (full-path links), and the pointer to the References page. Verify with `get_conventions` on htl.dev.
- [x] 5.2 Correct `grade-tests/SKILL.md` and `grade-tests/beurteilung-vorlage.md` where they name the old layout. Verify with `get_skill_bundle`.
- [x] 5.3 Update the memory note `securelectures-topics-layout` to the new layout.
