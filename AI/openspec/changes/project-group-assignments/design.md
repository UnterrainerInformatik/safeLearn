## Context

- **`project-handout`** (archived 2026-12-13): a project has 1–10 handouts. Each handout defines group n by its position (`project_handout.id`, `position`). Every student on the roster is in exactly one group (`project_group.handout_id`, NULL = group 1). Reordering moves groups with their handouts. Removing a handout puts its students into group 1. A project runs from the teacher's start to the teacher's end.
- **`submission-platform`**: one assignment per column (`submission_assignment.assessment_id` is the PK), individual, unlisted, with the column's name and date. `REPO_LINK` is filled from its accept link.
- **`submission-roster`**: `platform_account` links a GitHub id and login to a safeLearn student, instance-wide. An automatic sync records accepted invitations and links by id.

From foundation50/classroom50 at `4c7bf8f` (2026-12-11):
- `schemas/assignments-v1.schema.json`: `mode: team` needs `team_formation` (`teacher` | `student`) and `max_group_size` (≥ 2). With `teacher`, accept clients refuse to found a team. A student must be on a team to accept, and teams are created `secret`.
- `schemas/teams-v1.schema.json`: `<classroom>/teams.json` = `{ schema, assignments: { <slug>: { teams: [{ slug, id, name?, members: [lowercased login] }] } } }`. It is the snapshot teacher tooling reconciles live teams against. Members are disjoint within an assignment.
- `schemas/group-team-v1.schema.json`: the team description holds `{"schema":"classroom50/group/v1","classroom","assignment","name?"}`. The team name is `classroom50-group-<GroupTeamHash(classroom, assignment)>-<n>`, where `GroupTeamHash` is the first 16 hex digits of sha256(lower(classroom) \0 lower(assignment)) (`cli/shared/contract/contract.go`).
- `gh teacher team create/add/remove` (`teamcmd/create.go`, `configrepo/group_team.go`): create the next free counter, write the description record, `PUT …/memberships/{login}` per member, record in `teams.json`. Members must be on `roster.csv`. A member already on another group of the assignment is refused, and the member count is capped by `max_group_size`. The team repo `<classroom>-<slug>-group-<n>` is created by the first member who accepts and is attached to the team then.
- The shared test data `group_vectors.json` and `group_membership_cases.json` pin the hash, the names and the records.

## Goals / Non-Goals

**Goals:**
- Gerald never opens Classroom 50's Teams page for a safeLearn project: the group table is the only place groups are made.
- Both shapes, (a) one template and (b) one template per group, with teamwork in one repo per group.
- Writes byte-compatible with Classroom 50's own teacher tooling, so its Teams page and `gh teacher team list` show no drift for what the server wrote.

**Non-Goals:**
- Student-formed teams (`team_formation: student`) and legacy `mode: group`.
- Group assignments for homework and offline tests. Their groups don't exist in safeLearn.
- Copying teams between assignments (`team copy`). safeLearn's group table is the source.
- Deleting teams or repositories. Nothing on the platform is ever deleted, as in `submission-platform`.
- Downloading or grading team repos (`download-classroom`, an instance skill, already handles group repos).

## Decisions

### D1 — The kind is chosen once, per project

`kind ∈ { individual, team, team_per_group }` is stored on the project's assignment record. It is offered when the assignment is created: in the project creation dialog, beside the existing "create assignment" option, and on the project page's "Create assignment". It is fixed afterwards. Classroom 50 refuses to switch an assignment between individual and team once set, and for (b) the shape of the records differs. A project with one handout can still choose a group kind, because the teacher usually adds handouts after creating the project.

Rejected: deciding the kind from the number of handouts. A project with five copies of one handout file (allowed by `project-handout`) is a legitimate variant (a) project.

### D2 — Records

Assignments are identified by a surrogate id. `handout_id` is NULL for the column-wide assignment of `individual` and `team`, and set for each handout's assignment of `team_per_group`. It is unique per (assessment_id, handout_id). Existing rows migrate 1:1 (kind `individual`, `handout_id` NULL).

`submission_team` stores:
- `assignment_id`
- `handout_id`, which says which group the team belongs to
- `slug`, `team_id`, `counter`
- `members`: the logins last written, sorted JSON
- `state` (`created | stale | failed`) and `error`

The team belongs to the **handout**, not the position. Reordering then only changes display names, never membership.

Removing a handout: in (b), its assignment record and team record are dropped and stay on the platform. The confirmation names the slug, as deleting a column does. In (a), the team is kept on the platform with its members. Its students move to group 1, so they are removed from it and added to group 1's team by the normal reconcile.

### D3 — Reconcile, not events

`exam/group-sync.js` `reconcile(projectId)` computes, per group with at least one student who has a link:
- `desired` = the logins of the group's students who have a `platform_account` link and have not left the roster, plus the stored members who have left the roster (D5);
- the assignment's `max_group_size` (D6);
- the team's display name, `Group <n>` (in German `Gruppe <n>`, from the instance language).

It then applies the difference to the live state:
1. Raise `max_group_size` in `assignments.json` if needed.
2. Create the missing teams (record, description).
3. `DELETE` a membership for each login that left a group, before adding.
4. `PUT` a membership for each login that joined.
5. Write `teams.json` once, with `sha` and retry.

Removes go before adds, because Classroom 50 tooling rejects a login in two teams of one assignment, and a crash in between must never leave a student in two teams.

A reconcile is queued after every group change, a random distribution, a handout add, remove or reorder, an automatic roster sync that recorded a link, a panel open (at most every 5 minutes), and a retry. It runs serialised per project and coalesced: ten quick moves give one run. Group changes commit first and never wait for it.

Rejected: writing per event. A random distribution of 30 students would be 30 racing writes to `teams.json`.

### D4 — Live drift

A reconcile reads the live team members, not only `submission_team.members`. Logins linked to a student of the course follow the group table, even if someone changed them in Classroom 50. Logins of accounts **not** linked to any student of the course (a teacher testing, a TA) are left alone and listed on the panel as "not managed". This follows `submission-roster`'s line: what safeLearn knows, it keeps in step; what it doesn't know, it never removes.

### D5 — Leavers stay

A student who leaves the roster keeps their stored group (`project-handout`) and is not removed from their team. This matches roster sync's never-remove rule. A student who returns needs nothing.

### D6 — `max_group_size`

`max(2, largest desired team)`, only ever raised, written before adding members. Rejected: a fixed large number such as 30. Classroom 50 shows the cap to students, and a cap far above reality reads as wrong.

### D7 — Variant (b) assignments

Each handout gets its own team assignment. Its slug is `deriveSlug("<project name> <n>")`, where n is the position when the assignment is created, under the existing uniqueness rules, and it is fixed afterwards. Its display name is `<project name> – Group <n>`, kept current on rename and reorder. Its due date is the project's date, and its optional template is per handout (field beside the handout's path). It holds exactly one team, created as soon as the group has a student with a link. A handout added to a running project gets its assignment at once, if the option on the add dialog stays ticked, as it does by default.

### D8 — REPO_LINK

The variable resolver for a project handout already knows which handout it renders (preview, print and served page all render one handout). `REPO_LINK` = the accept link of the assignment with that handout's `handout_id` in (b), of the column-wide one otherwise. "Counts as filled" is checked per handout, so start is refused naming exactly the handout whose assignment failed and has no teacher value.

### D9 — Closing (with `submission-close`)

The window events of `submission-close` apply to every assignment record of the project. End closes all of them and start opens all of them. The teacher's switch acts on all of them at once, because a per-group window has no use case.

### D10 — Seam

The adapter's `capabilities` gains `teams`, with these methods:
- `ensureTeamAssignment(binding, slug, { maxGroupSize })`
- `liveGroupTeams(binding, slug)`
- `createGroupTeam(binding, slug, { name })`
- `setGroupTeamName`
- `addMember` / `removeMember`
- `writeTeamsSnapshot(binding, mutate)`

`exam/group-sync.js` knows nothing about GitHub. Without `teams`, the group kinds are not offered.

## Risks / Trade-offs

- **A student moved after their group pushed work** loses access to the old repo. Gerald wanted it this way (backlog: "die Team-Mitgliedschaft ändern, das Repo bleibt"). The move dialog on the project page warns once an assignment has teams: "<name> leaves the repository of group 2 and joins group 4's."
- **Students without a GitHub link cannot accept** a teacher-formed team assignment, because they have no team. The panel shows the waiting count, and the handout says nothing extra. They join automatically once they accept the org invitation that roster sync sent.
- **Rate limits on a random distribution of a big class**: about 2 calls per moved student. At most 60 calls for 30 students, well within limits, and coalescing keeps it to one run.
- **The token is a member of teams it creates.** GitHub adds the creator as maintainer. As in `classroom50-roster`, the server drops itself from each team it creates, and a token login left in a team counts as "not managed".

## Migration Plan

The migration keeps every existing assignment as `individual`. Nothing changes for existing projects. Rollout: a sandbox classroom in `2627-WMC`, one project per variant, a test student account linked through roster sync, accept, move, check Classroom 50's Teams page and `gh teacher team list` (no drift).

## Open Questions

- Whether `PUT /orgs/{org}/teams/{slug}/memberships/{login}` for a login whose org invitation is still pending invites them again or fails. It is moot as long as only linked accounts are added, because linked means the invitation was accepted. To verify against the fake and the sandbox during the contract task.
