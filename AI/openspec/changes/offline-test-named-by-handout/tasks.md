## 1. Server: a test's name that follows its handouts

- [x] 1.1 `exam/handout-title.js`: `handoutTitleOf` answers `projectHandoutTitle([handout_a, handout_b])` for the column of an offline test that is not on paper; `followHandout` also writes `test.name`, both names cut to 80 characters (design D2). Unit tests in `test/exam-handout-title.test.js`: one handout `(03) Langtest 1 (TEST)` → `Langtest 1`, A/B → shared words, nothing shared → A's name, no handout → name kept, flag 0 → untouched, cut to 80
- [x] 1.2 `createOfflineTest` in `exam/tests.js` (design D3): empty or missing name with `handoutA` sets the flag and names the test by the title; neither name nor handout, or an empty name with `questionIds`, is refused (`exam.errors.tests.nameOrHandout` in `de.json`/`en.json`); a typed name with a handout stays typed. Unit tests for the scenarios "Created from its handout", "Neither a name nor a handout", "A typed name stays"
- [x] 1.3 `updateOfflineTest`: a name clears the flag, an empty name sets it and follows, refused without a handout or on paper; `followHandout` after every handout write of the call. Unit tests: "The handout changes", "Two group handouts", "Back to following", "An empty name without a handout", "The last handout removed", "A test from before"
- [x] 1.4 `updateColumn` in `exam/gradebook.js`: a name given for an offline test's column clears the flag; the column read answers `nameFromHandout` for such a column; the test read (`getTest`, list) answers `nameFromHandout`. Unit test
- [x] 1.5 `copyTest`: the copy follows when the source does and the name is kept (design D3); unit test with the same and another name
- [x] 1.6 `correctHandout` in `exam/references.js`: follow after a test's path correction too; check the submission platform's rename path for a following test's column with a bound course (unit test or existing one extended)

## 2. MCP

- [x] 2.1 `exam/mcp-tools/pool.js`: `create_test` with optional `name`, `update_test` with an empty `name`, descriptions per design D6; answers and `get_test`/`list_tests` carry `nameFromHandout`. Extend `test/mcp-tools.test.js` with "Creating an offline test from its handout", "Naming it", "No name and no handout"; update `docs-mcp.md`

## 3. Client

- [x] 3.1 `offlineTestForm` in `exam/client/tests.js` (design D4): handout line with Choose / Change / Remove, name not required and the title as placeholder while a handout is chosen, a hint that an empty name follows the handout, `handoutA` in the post, the refusal shown in the form; new i18n keys in `de.json` and `en.json` (BabelEdit format)
- [x] 3.2 Rename popover (design D5): empty field with the name as placeholder for a following test, an empty save allowed for a test with a handout and not on paper; the head retitles from the answer
- [x] 3.3 `exam/client/gradebook.js`: the column dialog of an offline test's column needs no change beyond reading the renamed column - verify the name field still shows the stored name and that typing one there leaves the test's page as today

## 4. Verification and docs

- [x] 4.1 Browser tests in `test/exam-offline.test.js`: create a test by choosing a handout with an empty name → its page is titled by the handout and lists it as handout A; submit with neither → message, no test; Rename emptied → follows again; choosing another handout on the page renames the head
- [x] 4.2 Firefox headless: measure the form with the handout line at a narrow width ([[gerald-uses-firefox]])
- [x] 4.3 Update `test/coverage-map.json`, `docs-exam-module.md` (new offline test) and `AI/architecture.md` (names that follow a handout now include offline tests)
- [ ] 4.4 Run the unit tests and the touched browser groups; ask Gerald before a full `npm test` ([[test-runs-targeted-first]]) and add the change to `test-full-run-state`
