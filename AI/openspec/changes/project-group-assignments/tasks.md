## 1. Contract from the Classroom 50 sources

- [ ] 1.1 Vendor `cli/shared/testdata/{group_vectors,group_membership_cases}.json` from the pinned commit into `test/fixtures/classroom50/` and extend its README
- [ ] 1.2 Read `configrepo/group_team.go`, `teamcmd/create.go`, the teams snapshot writer, and the web app's team-mode assignment create/edit; record in design.md every API call and its order (team create, description, maintainer drop, membership PUT/DELETE, `teams.json` commit message), the team-mode fields of an assignment entry, and the open question about pending invitations

## 2. Data

- [ ] 2.1 Next free migration: surrogate id and `handout_id` on `submission_assignment` (unique per assessment and handout), `kind` on the project's record, `submission_team`; existing rows become `individual`; closed-year triggers on the new table
- [ ] 2.2 Migration test: existing assignments unchanged and still found by column; handout deletion drops its records only; closed-year writes refused

## 3. Adapter

- [ ] 3.1 `classroom50.js`: team-mode assignment create (`mode: team`, `team_formation: teacher`, `max_group_size`), `max_group_size` raise, group-team create with hash name and description record (passing `group_vectors`), self-drop as maintainer, member add and remove, display name, `teams.json` read-modify-write with `sha` and retry; `teams` in `capabilities`
- [ ] 3.2 Extend `test/fake-github.js`: group teams, memberships, team repos, `teams.json`
- [ ] 3.3 Adapter tests: byte-identical records against the vectors, membership disjointness (`group_membership_cases`), concurrent `teams.json` edit kept, token never in an error

## 4. Reconcile

- [ ] 4.1 New `exam/group-sync.js` `reconcile(projectId)` (D3–D6): desired members from `project_group` + `platform_account`, leavers kept, unmanaged accounts left alone, removes before adds, one snapshot write, `max_group_size` first, state and error per team
- [ ] 4.2 Queue: serialised and coalesced per project; triggers from `exam/projects.js` (group change, random distribution, handout add/remove/reorder/replace), from `exam/roster-sync.js` (link recorded), panel open (5 min), retry
- [ ] 4.3 Variant (b) (D7): per-handout assignments with slug, display name, template, due date; rename and reorder update display names; handout add offers creation; removal drops the records only
- [ ] 4.4 `REPO_LINK` per handout (D8) in preview, print, served page and the start check
- [ ] 4.5 If `submission-close` is in: window events and the switch act on all records of the project (D9)
- [ ] 4.6 Unit tests per spec scenario: teams from the table, move after repos exist, random distribution never puts a student on two teams, a drift made in Classroom 50 reverted, waiting student joins on link, `max_group_size` raised, reorder and remove in (b), GitHub down then retry, copy keeps kind

## 5. Routes and client

- [ ] 5.1 `exam/routes-submission.js` / `routes-projects.js`: kind on creation and on "Create assignment", per-handout template, team state and retry; through `classScope`, refused for students and student view; absent without `teams`
- [ ] 5.2 Client: kind choice in the project creation dialog and on the project page; per-handout template and assignment state in (b); team column, waiting count, "not managed" list, move warning once teams exist
- [ ] 5.3 i18n keys `exam.submission.groups.*` in `i18n/de.json` and `i18n/en.json`
- [ ] 5.4 Route tests: rights, a student never sees another group's link or any login, closed year read-only

## 6. MCP

- [ ] 6.1 `create_assignment` takes the kind and the per-handout templates; `get_project` returns kind, teams, waiting counts and per-group links; retry tool; absent without `teams`
- [ ] 6.2 MCP tests; `docs-mcp.md` and the `/ai` page

## 7. Docs and verification

- [ ] 7.1 `docs-exam-module.md`, `AI/architecture.md`
- [ ] 7.2 Run the targeted tests, then `npm test` once
- [ ] 7.3 Rollout on htl.dev: a sandbox classroom, one project per variant, a linked test student accepts, a move between groups is checked in Classroom 50's Teams page and with `gh teacher team list` (no drift)
