Source: AI/open-proposals.md — **Projektgruppen als Classroom-50-Gruppenabgabe**

## Why

This is the feature the submission-platform line of work exists for. Today a group project needs Gerald to rebuild in Classroom 50, by hand, the groups he already set up in safeLearn (`project-handout`: handout 1..10 = group 1..10). He creates the teams one by one, adds every member, and redoes it when a student moves. For a project with one template per group he also creates one assignment per group and pastes each link into the right handout.

The module now has everything needed to do this by itself:
- the groups (`project_group`);
- an assignment per project (`submission-platform`);
- a GitHub id for each student (`submission-roster`, archived 2026-12-13);
- a token that owns the org (`admin:org`).

Gerald decided on 2026-12-13 that both shapes are offered, because he has needed both, and that the teacher picks one when the assignment is created. In both shapes a group works together in one repository.

## What Changes

- **Three kinds of project assignment.** In a bound course, a project's assignment is one of these, picked when it is created and fixed afterwards, as Classroom 50 fixes an assignment's mode:
  - **Individual**: as today.
  - **Groups, one template**: one team assignment with one link. Each project group becomes a group team of that assignment, and every group starts from the same template. Variant (a) of the backlog.
  - **Groups, one template per group**: one team assignment per handout, each with its own optional template and its own link, holding exactly one team, that group's. Variant (b).
- **Teams follow the group table.** The server creates each group's team and keeps its members equal to the group's students. It writes `teams.json` and the GitHub teams as Classroom 50's teacher tooling does (`classroom50-group-<hash>-<n>`, secret, group record in the description). Moving a student moves their team membership. Their old repository keeps their commits, and they lose access to it with the team. A student without a linked GitHub account is listed as waiting and joins their team as soon as the roster sync links them. A student who leaves the roster stays in their team, as they keep their group.
- **`max_group_size`** is raised automatically to the largest group, at least 2, and never lowered.
- **REPO_LINK per group.** In variant (b), each group's handout is filled with its own group's accept link, in preview, print and the served page alike. In variant (a), every handout gets the one link. A handout added later in variant (b) gets its assignment when it is added. A removed handout's assignment stays in Classroom 50, like a deleted column's.
- **State on the project page.** Per group: the team, its members in the team, the students still waiting for a GitHub link, and in variant (b) the group's assignment state and link. Errors come with a retry. Platform failures never block a group change.
- **Closing** (`submission-close`): ending or starting a variant-(b) project closes or opens every group's assignment together.
- **Copying** a project keeps its kind. The copy has no groups yet, so its teams appear as its group table fills.
- **MCP**: `get_project` returns the kind, the teams and the per-group links, and the assignment tool takes the kind and the per-handout templates.

## Capabilities

### New Capabilities

- `submission-groups`: the kinds of project assignment, group teams kept in step with the group table, waiting students, `max_group_size`, per-group assignments of variant (b), state and retry, closing all of a project's assignments together, copying, rights, and MCP.

### Modified Capabilities

- `submission-platform`: "a column SHALL have at most one assignment" no longer holds for a variant-(b) project. The creation dialog of a project offers the kind. `REPO_LINK` is filled per group.

## Impact

- **Dependency**: `submission-close` should be applied first. This change extends closing to every assignment of a variant-(b) project.
- **Database**: next free migration. `submission_assignment` gets a surrogate id and a `handout_id` (NULL for a column-wide assignment, the handout for variant (b)), unique per (assessment, handout). It also gets `kind` (`individual | team | team_per_group`) on the column. A new `submission_team` table holds (assignment, handout/group, team slug, team id, counter, last synced members, state, error).
- **Server**: `exam/submission-platform/classroom50.js` gains team-mode assignment fields (`mode: team`, `team_formation: teacher`, `max_group_size`), group-team create, member add and remove, display name, and a read-modify-write of `teams.json`. All of it ports `cli/gh-teacher/internal/configrepo/group_team.go` and `teamcmd/create.go` and is checked against the vendored `group_vectors.json` and `group_membership_cases.json`. A new `exam/group-sync.js` reconciles the group table with the teams. Hooks go into `exam/projects.js` (group change, random distribution, handout add, remove and reorder) and `exam/roster-sync.js` (link recorded ⇒ waiting students join).
- **Client**: the kind choice in the project creation dialog and on "Create assignment". Template per handout on the project page in variant (b). A group/team state column and a waiting count on the project page.
- **i18n**: keys under `exam.submission.groups.*` in `i18n/de.json` and `i18n/en.json`.
- **MCP**: `exam/mcp-tools/submission.js` and `projects.js`, `docs-mcp.md`, `/ai`.
- **Tests**: against `test/fake-github.js`, extended with group teams, team repos and `teams.json`. Before rollout, one test project in a sandbox classroom on htl.dev: a student accepts in both variants, and a move between groups is checked in Classroom 50's Teams page.
- **Docs**: `docs-exam-module.md`, `AI/architecture.md`.
