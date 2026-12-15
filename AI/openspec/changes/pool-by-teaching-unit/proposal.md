## Why

Teachers who give a short repetition every lesson, and teachers who test a whole range of units at once, both need the pool's questions by teaching unit. Today the pool follows broad subjects ("Software-Architektur / Kommunikation" holds the MQTT questions, "Security" and "Sicherheit" stand side by side), questions can only be chosen one by one, and the list is not in the tree's order. Since 2026-12-15 the secureLectures corpus has a unit structure (`TOPICS/<year>/<Topic> (NN) <Title> (<KIND>)`) the pool can mirror.

Gerald decided on 2026-12-15:
- One set of about 4 multiple-choice questions per unit `(NN)`, that is per group of decks sharing a number.
- The same questions may come in the weekly repetition and in the larger test. No separate sets, no reserve.
- The 140 existing questions move into the new structure.
- All folders are created now, empty ones too. Questions are added over time.

## What Changes

- **Add all displayed questions.** With a course chosen, the pool list offers "Add all displayed (n)", which chooses every question the list shows for the test, and a counterpart that unchooses them.
- **Show only the chosen questions.** A filter lists what is chosen so far, across categories, so a test gathered from several units can be looked over before it is created.
- **Used in this class.** With a course chosen, each question already in a test of that class says so in its row, with the date.
- **Questions in the tree's order.** The list shows questions in the order of the category tree from top to bottom. Today it sorts by a category's position among its siblings only, which mixes the units of different topics. The MCP tool `list_questions` answers in the same order.
- **htl.dev data: the pool mirrors `TOPICS/`.** Categories `<year> / <Topic> / (NN) <Title>` are created, the 140 questions move there, and the emptied old categories are deleted. The assignment is in `mapping.md`, which Gerald reviews first.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `question-pool`: choosing all displayed questions, showing only the chosen ones, the use in the chosen course's class, and the order of the list.
- `mcp-pool-tools`: the order in which questions are listed.

## Impact

- `exam/pool.js` (`listQuestions`), `exam/routes-pool.js`, `exam/client/pool.js`, the translations, the module's styles, `docs-exam-module.md`, `docs-mcp.md`.
- No migration. No change to how a test is stored.
- Data on htl.dev: 107 new categories, 140 moved questions, 33 old categories removed. Tests, attempts and grades are not affected (design D6).
- The skills learn the new structure in the change `skills-instance-conventions`, which follows this one.
