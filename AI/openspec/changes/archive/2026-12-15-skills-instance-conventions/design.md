## Context

See proposal.md for the motivation. What shapes the approach:

- `middlewares/mcp/skills.js` offers core skills from `skills/` and instance skills from `SKILLS_DIR`. It reads only folders there, so a plain file beside them is ignored today. The secureLectures folder is a live Nextcloud mount.
- A skill can be used as a prompt or as an installed copy, and by a teacher whose instance is not secureLectures. It has to work without conventions.
- Some scripts enforce the old scheme: `build_handout.py` and `build_homework.py` exit when the file does not lie in the skill's own folder, `build_handout.py` demands the prefix `Handout - `, `build_shorttest_pdf.py` and `build_homework.py` read class, date or group from the name, `check_test.py` and `check_questions.py` warn about the name.
- `generate-online-test-questions` already takes its format from the server (`get_question_format`). The conventions follow the same pattern.

## Goals / Non-Goals

**Goals:**
- One place per instance that states the layout. Changing it there changes what every skill does on the next run.
- An instance without conventions notices nothing.

**Non-Goals:**
- A machine-read pattern language. The reader is an LLM, so the file is prose with tables and examples.
- The app checking file names or creating categories from them.
- Writing the missing questions of the units.

## Decisions

**D1 - `CONVENTIONS.md` in the instance's skills folder, returned by `get_conventions`.** The folder is already mounted, belongs to the instance, and is edited live. The tool returns the text, or says plainly that the instance has none and the skills' defaults apply.
*Alternatives:* a page in the corpus, rejected because its path would itself be a convention and the corpus is what students see. Environment variables, rejected because they need a deploy for each wording. A copy inside each skill bundle, rejected because a change would alter every skill's version and instance text would travel as core.

**D2 - What the file states.** Under fixed headings the skills refer to: *Material* (folder per year, name pattern, kinds with their codes, numbering), *Class issues* (dated files for one class), *Code* (where starter and final code go), *Question pool* (category path per unit, set size), and *Working files* (where input and intermediate files lie). A missing heading means the default for that part.

**D3 - One shared wording in the skills.** Each `SKILL.md` gets the same short section "Where files go": call `get_conventions`; where it speaks, it wins over the folders and names in this skill; otherwise use the skill's defaults; show the teacher the full target path before writing. Examples in the skills keep the default names and are marked as defaults. The text is repeated per skill, because a skill is handed out alone. A check in `test/mcp-skills.test.js` keeps the copies identical.

**D4 - Input follows too.** Where a skill looks for earlier decks, the matching exercise or a test's material, it looks at the unit's files by the conventions, not only in `generate-*/`. For a new unit it proposes the next free number and asks. For an existing unit it takes the unit's number.

**D5 - Scripts take facts, not names.** Location checks go. Where a value came from the name, the order is: option, then the document's own front matter or title, then the default name pattern. A name that does not match the default is no longer a warning. Outputs land beside the input unless `--out` names another place.

**D6 - Questions per unit.** Default 4 per unit, `multichoiceset` by the house rule. The category is taken from the server's list by year, topic and `(NN)`, never invented for a unit that already has one. If the unit already has questions, the skill reads them (`list_questions`) and fills up to 4 instead of repeating them. One file may hold several units, as the import format takes several categories. The import stays the teacher's step.

**D7 - secureLectures' texts.** `CONVENTIONS.md` states the decisions of `securelectures-topics-layout`: `TOPICS/<year>/<Topic> (NN) <Title> (<KIND>).md`, the kinds PRES, TECH, EXE, HW, MTST, STST, PROJ and the reserved ROUT, templates in `TOPICS/`, class issues in the class folder, code in the GitHub org `HTL-LEO-WMC`, and the pool as `<year> / <Topic> / (NN) <Title>`. It also says that renumbering a unit means renaming its pool category. No kind exists for a PDF handout yet. Until Gerald names one, it keeps the deck's name with `(HAND)`.

## Risks / Trade-offs

- [A skill ignores the conventions and uses its defaults] → Same short section near the top of every skill, the server instructions repeat it, and the target path is shown before writing.
- [A build script loses a check that caught real mistakes] → Missing class, date or group is still an error, only its source changes.
- [The conventions file is missing or unreadable after a share problem] → The tool says there is none, and the log names an unreadable file. The skill then shows the default path, which the teacher sees before writing.
- [A stale installed copy keeps the old behaviour] → Existing version check on connect.

## Migration Plan

1. Implement, release and merge to secureLectures.
2. Put `CONVENTIONS.md` into the Nextcloud skills folder, update `grade-tests` and the pages in `TOPICS/`.
3. Reconnect, let the installed skills update, and try each kind once.

Rollback: remove `CONVENTIONS.md`, and the skills fall back to their defaults.
