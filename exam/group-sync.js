/**
 * The group teams of a project's group assignment (`submission-groups`,
 * design D3-D6): the group table is the only place a teacher forms groups,
 * and the server keeps the platform's teams equal to it.
 *
 * `reconcile(db, projectId)` compares the group table with the live teams
 * and applies the difference, in this order:
 *
 *   1. the group size limit of each assignment raised when needed (D6);
 *   2. the missing teams created, each recorded the moment it exists, so a
 *      retry never makes a second one; their display names kept current;
 *   3. every membership a student leaves removed - across all of the
 *      project's assignments - before
 *   4. every membership a student joins is added, so a student is never on
 *      two teams of one assignment, not even after a crash in between;
 *   5. the classroom's `teams.json` written once, from the live state.
 *
 * Whom the server manages (D4, D5): the accounts linked to a student of the
 * course. A student who has not left follows the group table, also after a
 * change made on the platform, which is set back and noted (`drift`). An
 * account linked to no student of the course is left where it is and shown
 * as not managed. A student who left the roster keeps their team: their
 * account is never added and never removed.
 *
 * Runs are queued per project, one at a time, and coalesced: a burst of
 * group changes gives one run behind the current one. A group change commits
 * first and never waits for the platform. Nothing here knows GitHub: it asks
 * the platform's `teams` capability only (D10).
 */

import { getCourse, now, rosterOf } from "./classes.js";
import { asPlatformError, platform, redact } from "./submission-platform/index.js";
import { groupName, hasGroupTables, keepsTeams, projectKind, storedError as storedErrorView } from "./submission-link.js";

/** How often opening a project's page asks for a run (design D3). */
export const openReconcileIntervalMs = 5 * 60 * 1000;

/** A platform failure as stored with a team: `{ key, params }` JSON, nothing of the token in it. */
function storedError(error) {
  const failure = asPlatformError(error);
  return JSON.stringify({ key: failure.key, params: failure.params });
}

const groupKinds = new Set(["team", "team_per_group"]);

/** Whether the project `projectId` has a group assignment the server keeps teams for. */
export function keepsTeamsFor(db, projectId) {
  if (!keepsTeams() || !hasGroupTables(db)) return false;
  return groupKinds.has(projectKind(db, projectId)?.kind);
}

/**
 * The group table of the project as the server reads it: the handouts by
 * position, and every student of the course's roster - leavers too - with
 * the handout of their group (their stored one, else the first), whether
 * they left, and their linked login (lower case), if any.
 */
function groupTable(db, projectId, actor = platform()?.knownActorLogin?.() ?? null) {
  const self = actor ? actor.toLowerCase() : null;
  const project = db.prepare("SELECT * FROM assessment WHERE id = ?").get(projectId);
  const course = getCourse(db, project.course_id);
  const handouts = db.prepare("SELECT id, position FROM project_handout WHERE assessment_id = ? ORDER BY position").all(projectId);
  const stored = new Map(db.prepare("SELECT username, handout_id FROM project_group WHERE assessment_id = ?").all(projectId).map((row) => [row.username, row.handout_id]));
  const links = new Map(
    db
      .prepare("SELECT username, login FROM platform_account WHERE platform = ?")
      .all(platform().id)
      .map((row) => [row.username, String(row.login ?? "").toLowerCase()])
  );
  const first = handouts[0]?.id ?? null;
  const students = rosterOf(db, course.classId).map((entry) => {
    const own = stored.get(entry.username) ?? null;
    const handoutId = handouts.some((handout) => handout.id === own) ? own : first;
    // The platform's own account is never a student's: a student linked to it counts as not linked.
    const login = links.get(entry.username) || null;
    return { username: entry.username, left: entry.leftAt !== null, handoutId, login: login && login !== self ? login : null };
  });
  return { project, course, handouts, students, self };
}

/** The project's assignment rows the server keeps teams on: created or out of date, with a slug. */
function teamAssignments(db, projectId) {
  return db
    .prepare("SELECT * FROM submission_assignment WHERE assessment_id = ? AND platform = ? AND kind IN ('team', 'team_per_group') AND slug IS NOT NULL AND state IN ('created', 'stale') ORDER BY id")
    .all(projectId, platform().id);
}

function teamRows(db, assignmentId) {
  return db.prepare("SELECT * FROM submission_team WHERE assignment_id = ? ORDER BY id").all(assignmentId);
}

const sortedJson = (logins) => JSON.stringify([...new Set(logins)].sort());

/**
 * Brings the project's teams in line with its group table as it is now (see
 * the module's comment). Failures are stored per team, with the platform's
 * reason; nothing is thrown for them. A closed year, a project without a
 * group assignment and a platform without teams are left alone.
 */
export async function reconcile(db, projectId) {
  if (!keepsTeamsFor(db, projectId)) return;
  const adapter = platform();
  const project = db.prepare("SELECT course_id FROM assessment WHERE id = ?").get(projectId);
  if (!project || getCourse(db, project.course_id).year.closed) return;
  const { lang } = projectKind(db, projectId);
  const actor = adapter.actorLogin ? await adapter.actorLogin().catch(() => null) : null;
  const table = groupTable(db, projectId, actor);
  const position = new Map(table.handouts.map((handout) => [handout.id, handout.position]));
  const managed = new Map(table.students.filter((student) => student.login).map((student) => [student.login, student]));
  // The platform's own account never stays on a group team: it is removed like a student who moved away.
  if (table.self) managed.set(table.self, { username: null, left: false, handoutId: null, login: table.self });
  const desiredOf = (handoutId) =>
    table.students.filter((student) => !student.left && student.login && student.handoutId === handoutId).map((student) => student.login);

  // Per assignment: its live teams, and what each team should hold.
  const plans = [];
  for (const assignment of teamAssignments(db, projectId)) {
    const binding = JSON.parse(assignment.binding);
    const covered = assignment.kind === "team_per_group" ? table.handouts.filter((handout) => handout.id === assignment.handout_id) : table.handouts;
    const plan = { assignment, binding, failed: null, teams: [] };
    plans.push(plan);
    let live;
    try {
      live = await adapter.liveGroupTeams(binding, assignment.slug);
    } catch (error) {
      plan.failed = error;
      continue;
    }
    const liveSlugs = new Set(live.map((team) => team.slug));
    // A recorded team that is gone from the platform is forgotten; its group gets a new one.
    for (const row of teamRows(db, assignment.id)) {
      if (row.slug && !liveSlugs.has(row.slug)) db.prepare("DELETE FROM submission_team WHERE id = ?").run(row.id);
    }
    const rows = teamRows(db, assignment.id);
    const bySlug = new Map(rows.filter((row) => row.slug).map((row) => [row.slug, row]));
    // A team whose creation answer was lost: an unrecorded live team of the right record name for a group without one (design D6 of submission-platform).
    for (const handout of covered) {
      const name = groupName(lang, handout.position);
      if (rows.some((row) => row.handout_id === handout.id && row.slug)) continue;
      const lost = live.find((team) => team.trusted && !bySlug.has(team.slug) && team.name === name);
      if (!lost) continue;
      const record = recordTeam(db, assignment.id, handout.id, lost, name);
      bySlug.set(lost.slug, record);
      rows.push(record);
    }
    for (const team of live) {
      const row = bySlug.get(team.slug) ?? null;
      const handoutId = row?.handout_id ?? null;
      const ours = handoutId !== null && covered.some((handout) => handout.id === handoutId);
      plan.teams.push({ row, live: team, handoutId, desired: ours ? desiredOf(handoutId) : [] });
    }
    // The groups with a linked student and no live team yet: created below.
    for (const handout of covered) {
      const desired = desiredOf(handout.id);
      if (desired.length === 0 || plan.teams.some((team) => team.handoutId === handout.id)) continue;
      const row = rows.find((candidate) => candidate.handout_id === handout.id) ?? null;
      plan.teams.push({ row, live: null, handoutId: handout.id, desired });
    }
  }

  // The removes and adds of every team, from the live members.
  for (const plan of plans) {
    for (const team of plan.teams) {
      const live = (team.live?.members ?? []).map((member) => member.login.toLowerCase());
      const leaver = (login) => managed.get(login)?.left === true;
      team.removes = live.filter((login) => managed.has(login) && !leaver(login) && !team.desired.includes(login));
      team.adds = team.desired.filter((login) => !live.includes(login));
      team.final = [...live.filter((login) => !team.removes.includes(login)), ...team.adds];
      const written = team.row ? JSON.parse(team.row.members) : null;
      // A managed account whose membership differs from what the server wrote last was changed on the platform.
      team.drift = (written === null ? [] : [...team.removes.filter((login) => !written.includes(login)), ...team.adds.filter((login) => written.includes(login))]).filter((login) => login !== table.self);
      team.error = null;
    }
  }

  // 1. The group size limit, before any member is added.
  for (const plan of plans) {
    if (plan.failed) continue;
    const largest = Math.max(2, ...plan.teams.map((team) => team.final.length));
    if (largest <= (plan.assignment.max_group_size ?? 0)) continue;
    try {
      const limit = await adapter.ensureTeamAssignment(plan.binding, plan.assignment.slug, { maxGroupSize: largest });
      db.prepare("UPDATE submission_assignment SET max_group_size = ? WHERE id = ?").run(Math.max(largest, limit), plan.assignment.id);
    } catch (error) {
      plan.failed = error;
    }
  }

  // 2. The missing teams, and the display names.
  for (const plan of plans) {
    if (plan.failed) continue;
    for (const team of plan.teams) {
      if (team.handoutId === null) continue;
      const name = groupName(lang, position.get(team.handoutId));
      try {
        if (!team.live) {
          const created = await adapter.createGroupTeam(plan.binding, plan.assignment.slug, { name });
          team.row = recordTeam(db, plan.assignment.id, team.handoutId, { ...created, members: [] }, name, team.row);
          team.live = { ...created, name, members: [] };
        } else if (team.live.name !== name || (team.row && team.row.name !== name)) {
          await adapter.setGroupTeamName(plan.binding, plan.assignment.slug, team.live.slug, name);
          team.live.name = name;
          if (team.row) db.prepare("UPDATE submission_team SET name = ? WHERE id = ?").run(name, team.row.id);
        }
      } catch (error) {
        team.error = error;
        if (!team.live) failTeamCreation(db, plan.assignment.id, team.handoutId, error);
      }
    }
  }

  // 3. Every remove before any add, so no account is ever on two teams.
  const stillOn = new Set();
  for (const plan of plans) {
    if (plan.failed) continue;
    for (const team of plan.teams) {
      if (!team.live) continue;
      for (const login of team.removes) {
        try {
          await adapter.removeMember(plan.binding, team.live.slug, login);
        } catch (error) {
          team.error ??= error;
          stillOn.add(login);
          team.final.push(login);
        }
      }
    }
  }

  // 4. The adds; an account whose remove failed waits for the next run.
  for (const plan of plans) {
    if (plan.failed) continue;
    for (const team of plan.teams) {
      if (!team.live) continue;
      for (const login of team.adds) {
        if (stillOn.has(login)) {
          team.final = team.final.filter((candidate) => candidate !== login);
          team.error ??= new Error(`${login} is still on another team`);
          continue;
        }
        try {
          await adapter.addMember(plan.binding, team.live.slug, login);
        } catch (error) {
          team.error ??= error;
          team.final = team.final.filter((candidate) => candidate !== login);
        }
      }
    }
  }

  // 5. One snapshot per classroom, from the live state of every team of each assignment.
  const byClassroom = new Map();
  for (const plan of plans) {
    if (plan.failed) continue;
    const key = `${plan.binding.org.toLowerCase()}/${plan.binding.classroom}`;
    if (!byClassroom.has(key)) byClassroom.set(key, { binding: plan.binding, plans: [] });
    byClassroom.get(key).plans.push(plan);
  }
  for (const { binding, plans: classroomPlans } of byClassroom.values()) {
    try {
      await adapter.writeTeamsSnapshot(binding, (file) => {
        for (const plan of classroomPlans) {
          const bucket = file.assignments[plan.assignment.slug] ?? { teams: [] };
          const previous = new Map((bucket.teams ?? []).map((team) => [team?.slug, team]));
          const known = new Set(["slug", "id", "name", "members", "formation"]);
          const teams = plan.teams
            .filter((team) => team.live)
            .sort((a, b) => a.live.counter - b.live.counter)
            .map((team) => {
              const extra = Object.fromEntries(Object.entries(previous.get(team.live.slug) ?? {}).filter(([key]) => !known.has(key)));
              return { ...extra, slug: team.live.slug, id: team.live.id ?? 0, name: team.live.name ?? "", members: [...new Set(team.final)], formation: "teacher" };
            });
          file.assignments[plan.assignment.slug] = { ...bucket, teams };
        }
        return true;
      });
    } catch (error) {
      for (const plan of classroomPlans) for (const team of plan.teams) team.error ??= error;
    }
  }

  // The outcome per team.
  const at = now();
  for (const plan of plans) {
    if (plan.failed) {
      console.warn(`[exam] Group teams of project ${projectId} (${plan.assignment.slug}) failed: ${redact(asPlatformError(plan.failed).message)}`);
      db.prepare("UPDATE submission_team SET state = CASE WHEN slug IS NULL THEN 'failed' ELSE 'stale' END, error = ?, updated_at = ? WHERE assignment_id = ?").run(
        storedError(plan.failed),
        at,
        plan.assignment.id
      );
      // A group with a linked student and no team row yet shows the failure too.
      for (const handout of plan.assignment.kind === "team_per_group" ? table.handouts.filter((handout) => handout.id === plan.assignment.handout_id) : table.handouts) {
        if (desiredOf(handout.id).length > 0 && !teamRows(db, plan.assignment.id).some((row) => row.handout_id === handout.id)) failTeamCreation(db, plan.assignment.id, handout.id, plan.failed);
      }
      continue;
    }
    for (const team of plan.teams) {
      // A team the server did not make is only emptied of the students it manages, never recorded.
      if (!team.live || !team.row) continue;
      const row = team.row;
      if (team.error) console.warn(`[exam] Group team ${team.live.slug} of project ${projectId} failed: ${redact(asPlatformError(team.error).message)}`);
      db.prepare("UPDATE submission_team SET members = ?, drift = ?, state = ?, error = ?, team_id = COALESCE(?, team_id), updated_at = ? WHERE id = ?").run(
        sortedJson(team.final),
        sortedJson(team.drift),
        team.error ? "stale" : "created",
        team.error ? storedError(team.error) : null,
        team.live.id ?? null,
        at,
        row.id
      );
    }
  }
}

/** Records a live team as the team of `handoutId` (null: none, a team the server only follows), filling a failed row; answers the row. */
function recordTeam(db, assignmentId, handoutId, team, name, failedRow = null) {
  const at = now();
  if (failedRow && failedRow.slug === null) {
    db.prepare("UPDATE submission_team SET slug = ?, team_id = ?, counter = ?, name = ?, state = 'created', error = NULL, updated_at = ? WHERE id = ?").run(
      team.slug,
      team.id ?? null,
      team.counter,
      name,
      at,
      failedRow.id
    );
    return db.prepare("SELECT * FROM submission_team WHERE id = ?").get(failedRow.id);
  }
  const members = sortedJson((team.members ?? []).map((member) => member.login.toLowerCase()));
  db
    .prepare(
      `INSERT INTO submission_team (assignment_id, handout_id, slug, team_id, counter, name, members, state, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'created', ?)
       ON CONFLICT (assignment_id, slug) DO UPDATE SET handout_id = COALESCE(submission_team.handout_id, excluded.handout_id)`
    )
    .run(assignmentId, handoutId, team.slug, team.id ?? null, team.counter, name, members, at);
  return db.prepare("SELECT * FROM submission_team WHERE assignment_id = ? AND slug = ?").get(assignmentId, team.slug);
}

/** Notes that the team of `handoutId` could not be created: its failed row, made or updated. */
function failTeamCreation(db, assignmentId, handoutId, error) {
  const at = now();
  const existing = db.prepare("SELECT id FROM submission_team WHERE assignment_id = ? AND handout_id = ?").get(assignmentId, handoutId);
  if (existing) db.prepare("UPDATE submission_team SET state = CASE WHEN slug IS NULL THEN 'failed' ELSE 'stale' END, error = ?, updated_at = ? WHERE id = ?").run(storedError(error), at, existing.id);
  else db.prepare("INSERT INTO submission_team (assignment_id, handout_id, state, error, updated_at) VALUES (?, ?, 'failed', ?, ?)").run(assignmentId, handoutId, storedError(error), at);
}

// ------------------------------------------------------------------ the queue

const runs = new Map(); // projectId -> { again, promise }
const opened = new Map(); // projectId -> when opening the page last asked for a run

/**
 * Queues a run for the project: after the current change committed, one at
 * a time per project; a request while one runs asks for one more run behind
 * it, however many come. Never throws. Answers when the queue is empty.
 */
export function queueReconcile(db, projectId) {
  if (!keepsTeams()) return Promise.resolve();
  const current = runs.get(projectId);
  if (current) {
    current.again = true;
    return current.promise;
  }
  const entry = { again: false, promise: null };
  runs.set(projectId, entry);
  entry.promise = (async () => {
    try {
      await new Promise((resolve) => setImmediate(resolve));
      do {
        entry.again = false;
        // A database closed meanwhile (a check's, at its end) has nothing left to sync.
        if (db.isOpen === false) break;
        try {
          await reconcile(db, projectId);
        } catch (error) {
          console.error(`[exam] Syncing the group teams of project ${projectId} failed: ${redact(error?.message ?? error)}`);
        }
      } while (entry.again);
    } finally {
      runs.delete(projectId);
    }
  })();
  return entry.promise;
}

/** A run because a teacher opened the project's page: at most once every five minutes per project. */
export async function reconcileOnOpen(db, projectId) {
  if (!keepsTeamsFor(db, projectId)) return;
  const last = opened.get(projectId) ?? 0;
  if (Date.now() - last < openReconcileIntervalMs) return;
  opened.set(projectId, Date.now());
  await queueReconcile(db, projectId);
}

/** The retry of the page and the tool: a run now, its outcome stored on the teams. */
export async function retryTeams(db, projectId) {
  db.prepare("UPDATE submission_team SET error = NULL WHERE assignment_id IN (SELECT id FROM submission_assignment WHERE assessment_id = ?)").run(projectId);
  await queueReconcile(db, projectId);
}

/**
 * Queues a run for every group project whose course has one of `usernames`
 * on its roster, in an open year: a link the roster sync recorded lets a
 * waiting student join their team (design D3).
 */
export function queueForStudents(db, usernames) {
  if (!keepsTeams() || !hasGroupTables(db) || usernames.length === 0) return;
  const marks = usernames.map(() => "?").join(", ");
  const ids = db
    .prepare(
      `SELECT DISTINCT a.id FROM submission_project p
       JOIN assessment a ON a.id = p.assessment_id
       JOIN course k ON k.id = a.course_id
       JOIN class c ON c.id = k.class_id
       JOIN school_year y ON y.id = c.school_year_id
       JOIN roster_entry r ON r.class_id = c.id
       WHERE p.kind IN ('team', 'team_per_group') AND y.closed_at IS NULL AND r.username IN (${marks})`
    )
    .all(...usernames)
    .map((row) => row.id);
  for (const id of ids) queueReconcile(db, id);
}

/** Resolves once every run queued now has finished, for the checks. */
export async function groupSyncSettled() {
  await new Promise((resolve) => setImmediate(resolve));
  while (runs.size > 0) await Promise.all([...runs.values()].map((entry) => entry.promise));
}

/** Forgets when a page last asked for a run, for the checks. */
export function resetOpenReconciles() {
  opened.clear();
}

// ------------------------------------------------------------ handout order

/**
 * Keeps every group's assignment and team with its handout when the handouts
 * are put in a new order (design D2, D7): `project-handout` moves the files
 * and students between the handout rows, so the rows of this module follow
 * the same `target` map (old handout id → new handout id). A per-group
 * assignment whose position changed is marked out of date, so its display
 * name follows. Inside the order's transaction.
 */
export function followHandoutOrder(db, projectId, target) {
  if (!hasGroupTables(db)) return;
  const moves = [...target].filter(([from, to]) => from !== to);
  if (moves.length === 0) return;
  // A permutation passes through ids that are taken for a moment: the references are checked at the commit.
  db.exec("PRAGMA defer_foreign_keys = ON");
  const assignment = db.prepare("UPDATE submission_assignment SET handout_id = ? WHERE assessment_id = ? AND handout_id = ?");
  const team = db.prepare("UPDATE submission_team SET handout_id = ? WHERE handout_id = ? AND assignment_id IN (SELECT id FROM submission_assignment WHERE assessment_id = ?)");
  for (const [from] of moves) {
    assignment.run(-from, projectId, from);
    team.run(-from, from, projectId);
  }
  for (const [from, to] of moves) {
    assignment.run(to, projectId, -from);
    team.run(to, -from, projectId);
  }
  db.prepare(
    "UPDATE submission_assignment SET state = 'stale', error = NULL, updated_at = ? WHERE assessment_id = ? AND handout_id IS NOT NULL AND state IN ('created', 'stale')"
  ).run(now(), projectId);
}

// ------------------------------------------------------------------ the view

/**
 * The teams of the project as its page and `get_project` read them, or
 * undefined without a group assignment the server keeps teams for: per
 * handout, its group's number, its team (`{ slug, state, error, members,
 * notManaged, drift }`, null while there is none), the students on it as
 * `{ username, login }`, the usernames still waiting for a linked account,
 * and teams the server still follows whose handout was removed (`orphans`).
 * Logins are a teacher's to see only; the routes and tools ask for that.
 */
export function teamsView(db, projectId) {
  if (!keepsTeamsFor(db, projectId)) return undefined;
  const table = groupTable(db, projectId);
  const rows = db
    .prepare(
      `SELECT t.*, s.kind, s.handout_id AS assignment_handout FROM submission_team t JOIN submission_assignment s ON s.id = t.assignment_id
       WHERE s.assessment_id = ? ORDER BY t.id`
    )
    .all(projectId);
  const linked = new Set(table.students.filter((student) => student.login).map((student) => student.login));
  const teamOf = (row) => {
    if (!row) return null;
    const members = JSON.parse(row.members);
    return {
      slug: row.slug,
      state: row.state,
      error: storedErrorView(row.error),
      members,
      notManaged: members.filter((login) => !linked.has(login) && login !== table.self),
      drift: JSON.parse(row.drift ?? "[]"),
    };
  };
  const groups = table.handouts.map((handout) => {
    const students = table.students.filter((student) => !student.left && student.handoutId === handout.id);
    const row = rows.find((candidate) => candidate.handout_id === handout.id) ?? null;
    const team = teamOf(row);
    return {
      group: handout.position,
      handoutId: handout.id,
      team,
      onTeam: students.filter((student) => student.login && team?.members.includes(student.login)).map((student) => ({ username: student.username, login: student.login })),
      waiting: students.filter((student) => !student.login).map((student) => student.username),
    };
  });
  const orphans = rows.filter((row) => row.handout_id === null && row.slug).map(teamOf);
  return { groups, orphans, hasTeams: rows.some((row) => row.slug) };
}
