## Why

A new offline test asks for a name first; its handout is chosen afterwards on the test's page. The teacher types a name that the handout page already carries (`(03) Langtest 1 (TEST)` → `Langtest 1`), and a typed name easily differs from the material. Homework and projects already take their name from the handout (`handout-named-bricks`); offline tests do not.

## What Changes

- **The "New offline test" form offers the handout as an alternative to the name.** Beside the name field the form has "Choose handout…", opening the corpus picker used everywhere else. With a handout chosen the name may stay empty; the field then shows the handout's title as its placeholder. The test is created with that handout as handout A.
- **An offline test's empty name follows its handouts.** The name is the handout page's name as material names read it (without position and kind); with handouts A and B it is the leading words both names share, otherwise A's name - the rule a project has. It changes when a handout is chosen, changed or removed, and keeps its last title when the last handout is removed.
- **A typed name stands.** A name typed in the form, in Rename or in the column's dialog stops following. Rename on the test's page accepts an empty name for a test with a handout and makes it follow again, showing the title as placeholder.
- **A name stays required without a handout**, and for a test on paper created from pool questions.
- **Existing offline tests keep their names** and count as typed.
- **Copy** keeps following when the copy keeps the name, as a project's copy does.
- **MCP:** `create_test` (offline) takes no `name` when `handoutA` is given; `update_test` takes an empty `name` as "follow the handout"; a test's read says whether its name follows.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `offline-test`: an offline test is created with a name or with a handout; a name left empty follows the test's handouts, on the test and on its column.
- `mcp-pool-tools`: an offline test is created from handout files without a name, an empty name makes it follow its handouts, and a test's read says whether its name follows.

## Impact

- Database: none - `assessment.name_from_handout` (migration 052) is reused; an offline test always has its column.
- Server: `exam/tests.js` (`createOfflineTest`, `updateOfflineTest`, `copyTest`, test read), `exam/handout-title.js` (`handoutTitleOf`/`followHandout` for an offline test's column, also writing `test.name`), `exam/gradebook.js` (column rename clears the flag; column read answers `nameFromHandout` for an offline test's column), `exam/references.js` (follow after a path correction).
- Client: `exam/client/tests.js` (`offlineTestForm`, Rename popover), `exam/client/gradebook.js` (name placeholder for an offline test's column), i18n `de.json`/`en.json` (BabelEdit format).
- MCP: `exam/mcp-tools/pool.js` (`create_test`, `update_test`, `get_test`).
- Tests: `test/exam-handout-title.test.js`, `test/exam-tests.test.js`, `test/exam-offline.test.js`, `test/mcp-tools.test.js`, `test/coverage-map.json`.
