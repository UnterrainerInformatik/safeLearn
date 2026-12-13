# Classroom 50 shared test vectors

Vendored verbatim from [foundation50/classroom50](https://github.com/foundation50/classroom50),
`cli/shared/testdata/`, at commit `4c7bf8f6894b3ae15253a3e3cb80281cab4bbc2e`
(2026-12-10, read 2026-12-13):

- `invite_vectors.json` — invite team name hash and the `classroom50/invite/v1` record bytes
- `roster_row_cases.json` — the `roster.csv` row keep rule
- `roster_header_cases.json` — the `roster.csv` header rules
- `team_description_cases.json` — Go `json.Marshal` escaping of a team description
- `group_vectors.json` — group team name hash (`classroom50-group-<hash>-<n>`)
- `group_membership_cases.json` — the group-membership export; safeLearn uses its
  `default_name` rule (an unnamed group reads as `Group <n>`)

The Classroom 50 web app and its CLI pin themselves to the same files. The ports in
`exam/submission-platform/classroom50-roster.js` and `classroom50-groups.js` are
checked against every case (`test/submission-roster.test.js`,
`test/submission-groups.test.js`). A failing vector means the port is wrong, not the
vector. Replacing these files is a deliberate step, taken when Classroom 50 changes
its contract: update the commit above together with the port.
