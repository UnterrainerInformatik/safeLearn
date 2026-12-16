## Context

See proposal.md for the decisions. This is the second move of the same pages within days; the first is recorded in `archive/2026-12-15-securelectures-topics-layout` (design and `mapping.md`). Its mechanisms still hold:

- **Wiki links resolve by file name**, and for a name that exists more than once only by the full path from the corpus root. Obsidian writes exactly that: the plain name while it is unique, the full path for every page of a name as soon as there are two. The share's root is the vault's root, so both agree on the path.
- **The exam DB stores corpus paths** relative to the corpus root in `test.handout_a`, `test.handout_b`, `project_handout.path` and `homework_handout.path`. A path that does not resolve is shown red and served to nobody.
- **Link forms in the share:** plain, aliased, anchored, embeds, and aliased links inside tables with the pipe escaped (`[[X\|text]]`).

New this time:
- The new name follows from the old one by rule: the topic is the text before ` (NN)`. No judgment per file is needed, only a review.
- After `nav-name-parser-and-references`, the instance lists unresolved links and unresolved stored paths itself (page **References**, MCP tool `check_references`).

## Goals / Non-Goals

**Goals:**
- No link and no stored path that resolved before is unresolved after.
- Links are written exactly as Obsidian would write them, so Obsidian has nothing to "fix" later and the two never disagree.
- One evening, no half-moved state across a teaching day.

**Non-Goals:**
- Renaming titles, renumbering units or deciding duplicates. A file keeps its position, title and kind.
- Adding display texts to links whose text gets shorter (`[[(04) Queries (PRES)]]`). Gerald accepts what Obsidian shows.
- Moving `archive/TOPICS/` into topic folders.

## Decisions

**D1 - The mapping table is generated and reviewed.** A script writes `mapping.md` into this change's folder: old path, new path, topic folder. The topic is the old name's text before its position. Gerald reviews it, and in it sets the folder positions he wants (a column per topic folder, empty by default) and merges or renames topic folders where the first word is not the topic he wants. Nothing moves before he approves it.
*Alternative considered:* no table, rule only. Rejected: the folder positions are his to set, and the first move showed that a reviewed table catches odd cases (single-page topics such as `Scrum`, `DevOps`, `Parallelization`).

**D2 - Names that clash are decided over the whole share.** After applying the mapping in memory, the script collects every `.md` file name that exists more than once anywhere in the share, `archive/` and the class folders included. A link to such a page is written with the full path, for moved and unmoved pages alike. Every other link to a moved page is written as the plain new file name.

**D3 - Link rewrite keeps everything but the target.** Display text, heading and block parts, the embed mark and an escaped pipe stay as written. A link that already carried a path to a moved page is rewritten by the same rule (plain name if unique, full path if not).

**D4 - One-off script outside both repositories**, as in the first move: inputs are `mapping.md` and the share's path; steps are check (every old path exists, no target exists, no two rows share a target), move, rewrite links, write `db-update.sql` with one `UPDATE … WHERE <column> = '<old>'` per stored path in the mapping. `--dry-run` prints the moves and a count of rewritten links per file and changes nothing.

**D5 - Verification uses the instance.** Before the move, `check_references` on htl.dev is saved as the baseline (the dead links that exist today). After the move and the DB update it must return the same dead links, no ambiguous link and no stored path. The tree is then looked at in the browser.
*Alternative considered:* the script's own link check, as last time. Kept as the dry run's check, but the instance's answer is the one that counts: it is what readers get.

**D6 - Order of the evening.**
1. Baseline and DB backup.
2. Obsidian closed everywhere, Nextcloud client synced.
3. Dry run, then the move on one machine.
4. Wait until the client reports the share as synced.
5. DB update on babylon5.
6. Verification.
7. `CONVENTIONS.md` and `grade-tests`.

## Risks / Trade-offs

- [Nextcloud sync conflicts while 186 files move] → Obsidian closed on every machine, the move on one machine, and no DB update before the client reports the share as synced.
- [Dead handout paths between the move and the DB update] → Run it in the evening; check beforehand that no sitting runs and no homework deadline falls into that hour.
- [A file added later outside Obsidian makes a short link ambiguous] → That is what the References page and the skills' rule from `nav-name-parser-and-references` are for; `CONVENTIONS.md` states the rule for this instance.
- [Obsidian rewrites links on its own when it opens the vault after the move] → It does not: it rewrites only on a rename done inside it. D2 writes what it would have written.
- [Link texts lose the topic] → Accepted. Where it matters in a plan, a display text can be added by hand.

## Migration Plan

Rollback before the DB update: move the files back from the mapping (the script runs the table in reverse) and restore the rewritten files from the Nextcloud versions. After the DB update: the same, plus the DB backup's values for the four columns, restored with targeted UPDATEs, never the whole file.
