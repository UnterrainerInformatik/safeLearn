/**
 * The roster sync of the submission platform (`submission-roster`, design
 * D3 to D7): a bound course's roster kept in step with its classroom's.
 *
 * `buildPlan` reads the course's roster (its active students), the school
 * addresses the directory holds, the classroom's roster and its invitations,
 * and answers what a sync would do, grouped as the spec groups it:
 *
 *   link      an unlinked student row matched to a student, by e-mail, then by name
 *   invite    a student with no row in the classroom (or whose pending row has no invitation)
 *   fillIn    a linked row whose names or e-mail differ from the student's
 *   accepted  an accepted invitation to fold into its row
 *   resend    an expired invitation
 *   needsYou  a row matching more than one student or none, or conflicting with a link
 *   left      a linked row whose student is not on the course's roster
 *
 * `applyPlan` rebuilds the plan from fresh reads and applies the lines the
 * teacher ticked (or, for an automatic run, those it may apply alone) that
 * still read as they did: links into the database, every roster change in
 * one write, then the invitations, then the folded invite teams deleted.
 * The sync never removes a row, a member, an invitation or a link (design
 * D5, `submission-roster`: "The sync never removes").
 *
 * This module knows nothing about GitHub: the platform's `readRoster`,
 * `pendingInvitations`, `writeRoster`, `inviteByEmail` and `deleteInviteTeam`
 * do (design D1). Who may ask is the router's business.
 */

import { randomUUID } from "node:crypto";

import { ConflictError, getCourse, InvalidInputError, NotFoundError, now, onRosterChange, rosterOf } from "./classes.js";
import { asPlatformError, platform, PlatformError } from "./submission-platform/index.js";
import { githubIdOf, isPendingRow, isStaffRow, normalizeEmail } from "./submission-platform/classroom50-roster.js";
import { courseBinding } from "./submissions.js";
import { queueForStudents } from "./group-sync.js";
import { heldDirectoryPeople } from "../middlewares/directory-service.js";

/** The groups a teacher ticks; each of their lines is ticked by default. */
export const actionableGroups = Object.freeze(["link", "invite", "fillIn", "accepted", "resend"]);
/** The groups of a plan in the order the dialog shows them. */
export const planGroups = Object.freeze([...actionableGroups, "needsYou", "left"]);
/** What an automatic run applies alone (design D6). */
const automaticGroups = new Set(["invite", "accepted"]);
/** How long a preview's plan can be applied. */
export const planLifetimeMs = 15 * 60 * 1000;
/** How often opening the panel starts an automatic run, per course. */
export const openRunIntervalMs = 5 * 60 * 1000;

let directorySource = heldDirectoryPeople;

/** Replaces where the school addresses come from, for the checks; null restores the directory. */
export function setRosterDirectory(source) {
  directorySource = source ?? heldDirectoryPeople;
}

/** The instance's platform when it offers the roster capability, else null. */
export function rosterPlatform() {
  const adapter = platform();
  return adapter?.capabilities?.has("roster") ? adapter : null;
}

function requireRosterPlatform() {
  const adapter = rosterPlatform();
  if (!adapter) throw new NotFoundError("exam.errors.submission.noRosterSync");
  return adapter;
}

/** Whether the database has the tables of migration 036. */
function hasRosterTables(db) {
  return db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'platform_account'").get() !== undefined;
}

// ------------------------------------------------------------------ matching

/** A name as it is compared (design D4): lower case, no diacritics, `ß` as `ss`, whitespace runs collapsed. */
export function normalizeName(value) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Whether a row's names are a student's, in either order; both names are required. */
function namesMatch(row, student) {
  const first = normalizeName(row.first_name);
  const last = normalizeName(row.last_name);
  const given = normalizeName(student.givenName);
  const family = normalizeName(student.familyName);
  if (!first || !last || !given || !family) return false;
  return (first === given && last === family) || (first === family && last === given);
}

/** The cells a line was planned on, compared when it is applied. */
function rowSnapshot(row) {
  return { username: row.username, first_name: row.first_name, last_name: row.last_name, email: row.email, github_id: row.github_id };
}

/** The row a line names, in `rows`: by its account id, else its pending e-mail, else its line. */
function findRow(rows, rowKey) {
  if (!rowKey) return -1;
  if (/^\d+$/.test(rowKey)) return rows.findIndex((row) => githubIdOf(row.github_id) === rowKey);
  if (rowKey.startsWith("line:")) return rows.findIndex((row) => `line:${row.line}` === rowKey);
  return rows.findIndex((row) => isPendingRow(row) && normalizeEmail(row.email) === rowKey);
}

// ------------------------------------------------------------------ the plan

/**
 * The sync plan of a bound course (design D4, D5): `{ courseId, binding,
 * archived, lines, students, counts, logins, readAt }`. `lines` as the module
 * comment groups them, each `{ id, group, username, rowKey, before, after,
 * via, reason, candidates, dependsOn, row, dismiss, slug }`; `students` each
 * active student's state (`linked` with `login`, `invited`, `expired`,
 * `missing`); `logins` the linked accounts whose login changed. Writes
 * nothing. Refused while the directory holds nothing yet (design D7).
 */
export async function buildPlan(db, courseId, { people = undefined } = {}) {
  const adapter = requireRosterPlatform();
  const course = getCourse(db, courseId);
  const binding = courseBinding(db, courseId);
  if (!binding) throw new NotFoundError("exam.errors.submission.notBound");
  const directory = people === undefined ? directorySource() : people;
  if (!directory) throw new ConflictError("exam.errors.submission.directoryUnavailable");
  const emailOf = new Map(directory.map((person) => [person.username, normalizeEmail(person.email)]));
  const students = rosterOf(db, course.classId).filter((entry) => entry.leftAt === null);
  const onRoster = new Map(students.map((student) => [student.username, student]));
  const [roster, invitations, actor] = await Promise.all([
    adapter.readRoster(binding),
    adapter.pendingInvitations(binding),
    adapter.actorLogin ? adapter.actorLogin().catch(() => null) : null,
  ]);
  // The instance's own account (the bot that writes for safeLearn) is never a student: its row is skipped like a
  // teacher's, and a link to it - a mistaken pick - counts as none.
  const self = actor ? actor.toLowerCase() : null;
  const isSelf = (login) => self !== null && String(login ?? "").trim().toLowerCase() === self;

  const links = (hasRosterTables(db) ? db.prepare("SELECT * FROM platform_account WHERE platform = ?").all(adapter.id) : []).filter((link) => !isSelf(link.login));
  const linkById = new Map(links.map((link) => [link.account_id, link]));
  const linkByUsername = new Map(links.map((link) => [link.username, link]));
  const liveEmails = new Set(invitations.live.map((invitation) => invitation.email));
  const failedByEmail = new Map();
  for (const invitation of invitations.failed) failedByEmail.set(invitation.email, [...(failedByEmail.get(invitation.email) ?? []), invitation.id]);
  const recovered = new Map(
    invitations.teams
      .filter((team) => team.trusted && team.enrolled && team.members.length === 1)
      .map((team) => [team.email, { slug: team.slug, id: team.members[0].id, login: team.members[0].login }])
  );
  const byEmail = (email) => (email ? students.filter((student) => emailOf.get(student.username) === email) : []);
  const byName = (row) => students.filter((student) => namesMatch(row, student));

  const lines = [];
  const state = new Map();
  const claims = new Map(); // username -> [line ids or "linked:<id>"]
  const logins = [];
  const claim = (username, marker) => {
    if (username) claims.set(username, [...(claims.get(username) ?? []), marker]);
  };
  const display = (row) => ({ firstName: row.first_name, lastName: row.last_name, email: row.email, login: row.username });
  const fillFor = (student, row) => {
    const after = {};
    const given = String(student.givenName ?? "").trim();
    const family = String(student.familyName ?? "").trim();
    const email = emailOf.get(student.username) ?? "";
    if (given && row.first_name !== given) after.first_name = given;
    if (family && row.last_name !== family) after.last_name = family;
    if (email && normalizeEmail(row.email) !== email) after.email = email;
    return Object.keys(after).length > 0 ? after : null;
  };
  const needsYou = (row, rowKey, reason, candidates = [], extra = {}) =>
    lines.push({
      id: `needsYou:${rowKey}`,
      group: "needsYou",
      username: null,
      rowKey,
      before: row ? rowSnapshot(row) : null,
      reason,
      candidates,
      pickable: Boolean(row && githubIdOf(row.github_id)) && !["claimedTwice"].includes(reason),
      row: row ? display(row) : null,
      ...extra,
    });

  for (const row of roster.rows) {
    if (isStaffRow(row) || isSelf(row.username)) continue;
    const id = githubIdOf(row.github_id);
    const email = normalizeEmail(row.email);
    const rowKey = id ?? (email && isPendingRow(row) ? email : `line:${row.line}`);
    const before = rowSnapshot(row);

    if (id) {
      const link = linkById.get(id);
      if (link) {
        const hits = byEmail(email);
        if (hits.length === 1 && hits[0].username !== link.username) {
          needsYou(row, rowKey, "claimedTwice", [link.username, hits[0].username]);
          claim(link.username, `linked:${id}`);
          claim(hits[0].username, `conflict:${id}`);
          continue;
        }
        if (!onRoster.has(link.username)) {
          lines.push({ id: `left:${rowKey}`, group: "left", username: link.username, rowKey, before, row: display(row) });
          continue;
        }
        claim(link.username, `linked:${id}`);
        if (row.username && row.username !== link.login) logins.push({ id, login: row.username });
        state.set(link.username, { state: "linked", login: row.username || link.login });
        const after = fillFor(onRoster.get(link.username), row);
        if (after) lines.push({ id: `fillIn:${rowKey}`, group: "fillIn", username: link.username, rowKey, before, after, dependsOn: null, row: display(row) });
        continue;
      }
      let hits = byEmail(email);
      let via = "email";
      if (hits.length === 0) {
        hits = row.first_name && row.last_name ? byName(row) : [];
        via = "name";
      }
      if (hits.length !== 1) {
        needsYou(row, rowKey, hits.length > 1 ? "ambiguous" : "noMatch", hits.map((student) => student.username));
        continue;
      }
      const [student] = hits;
      const other = linkByUsername.get(student.username);
      if (other) {
        needsYou(row, rowKey, "claimedTwice", [student.username], { linkedLogin: other.login });
        claim(student.username, `conflict:${id}`);
        continue;
      }
      const linkId = `link:${rowKey}`;
      lines.push({ id: linkId, group: "link", username: student.username, rowKey, before, after: { accountId: id, login: row.username }, via, row: display(row) });
      claim(student.username, linkId);
      const after = fillFor(student, row);
      if (after) lines.push({ id: `fillIn:${rowKey}`, group: "fillIn", username: student.username, rowKey, before, after, dependsOn: linkId, row: display(row) });
      continue;
    }

    if (isPendingRow(row)) {
      const hits = byEmail(email);
      const student = hits.length === 1 ? hits[0] : null;
      const accepted = recovered.get(email);
      if (accepted) {
        const linkedElsewhere = (student && linkByUsername.get(student.username)?.account_id !== undefined && linkByUsername.get(student.username).account_id !== accepted.id) || (linkById.get(accepted.id) && linkById.get(accepted.id).username !== student?.username);
        if (linkedElsewhere) {
          needsYou(row, rowKey, "claimedTwice", student ? [student.username] : []);
          if (student) claim(student.username, `pending:${email}`);
          continue;
        }
        const lineId = `accepted:${rowKey}`;
        lines.push({ id: lineId, group: "accepted", username: student?.username ?? null, rowKey, before, after: { accountId: accepted.id, login: accepted.login }, slug: accepted.slug, row: display(row) });
        if (student) claim(student.username, lineId);
        continue;
      }
      if (!student) {
        needsYou(row, rowKey, hits.length > 1 ? "ambiguous" : "pendingUnmatched", hits.map((candidate) => candidate.username));
        continue;
      }
      claim(student.username, `pending:${email}`);
      if (liveEmails.has(email)) state.set(student.username, { state: "invited" });
      else if (failedByEmail.has(email)) {
        state.set(student.username, { state: "expired" });
        lines.push({ id: `resend:${rowKey}`, group: "resend", username: student.username, rowKey, before, after: { email }, dismiss: failedByEmail.get(email), row: display(row) });
      } else {
        // A pending row whose invitation never went out (a send that failed after the row was written): send it.
        state.set(student.username, { state: "missing" });
        lines.push({ id: `invite:${student.username}`, group: "invite", username: student.username, rowKey, before, after: { email }, rowExists: true, row: display(row) });
      }
      continue;
    }

    // A row with a login but no usable id, or only names: it names no account to link.
    const hits = email ? byEmail(email) : [];
    const candidates = hits.length > 0 ? hits : row.first_name && row.last_name ? byName(row) : [];
    for (const candidate of candidates) claim(candidate.username, `unresolved:${rowKey}`);
    needsYou(row, rowKey, "noAccount", candidates.map((candidate) => candidate.username), { pickable: false });
  }

  // A student two rows would link: neither is linked, both wait for the teacher.
  for (const [username, markers] of claims) {
    if (markers.length < 2) continue;
    for (const marker of markers) {
      const index = lines.findIndex((line) => line.id === marker && line.group === "link");
      if (index < 0) continue;
      const line = lines[index];
      lines.splice(index, 1, {
        id: `needsYou:${line.rowKey}`,
        group: "needsYou",
        username: null,
        rowKey: line.rowKey,
        before: line.before,
        reason: "duplicate",
        candidates: [username],
        pickable: true,
        row: line.row,
      });
      const fill = lines.findIndex((candidate) => candidate.dependsOn === line.id);
      if (fill >= 0) lines.splice(fill, 1);
    }
  }

  // Everyone on the roster no row stands for: invited by their school address, unless an invitation carries it already.
  for (const student of students) {
    if (claims.has(student.username)) continue;
    const email = emailOf.get(student.username) ?? "";
    if (!email) {
      lines.push({ id: `needsYou:${student.username}`, group: "needsYou", username: student.username, rowKey: null, before: { username: student.username, email: "" }, reason: "noSchoolEmail", candidates: [], pickable: false, row: null });
      state.set(student.username, { state: "missing" });
      continue;
    }
    if (liveEmails.has(email)) {
      state.set(student.username, { state: "invited" });
      continue;
    }
    state.set(student.username, { state: "missing" });
    lines.push({
      id: `invite:${student.username}`,
      group: "invite",
      username: student.username,
      rowKey: email,
      before: { username: student.username, email },
      after: { email, first_name: String(student.givenName ?? "").trim(), last_name: String(student.familyName ?? "").trim() },
      dismiss: failedByEmail.get(email) ?? [],
      rowExists: false,
      row: null,
    });
  }
  for (const line of lines) {
    if ((line.group === "link" || line.group === "accepted") && line.username) state.set(line.username, { state: "missing" });
  }
  for (const student of students) if (!state.has(student.username)) state.set(student.username, { state: "missing" });

  const plan = {
    courseId,
    platform: adapter.id,
    binding: { org: binding.org, classroom: binding.classroom },
    archived: roster.archived,
    lines,
    students: Object.fromEntries(state),
    names: Object.fromEntries(students.map((student) => [student.username, { givenName: student.givenName, familyName: student.familyName }])),
    logins,
    self,
    readAt: now(),
  };
  plan.counts = countsOf(plan.students, lines.filter((line) => ["link", "resend", "needsYou"].includes(line.group)).length);
  return plan;
}

/** The panel's counts from each student's state and the lines waiting for the teacher. */
function countsOf(students, waiting) {
  const counts = { linked: 0, invited: 0, expired: 0, missing: 0, waiting };
  for (const { state } of Object.values(students)) counts[state] = (counts[state] ?? 0) + 1;
  return counts;
}

/** The plan as the dialog and the tool show it: every line with its group, the students to pick from, the counts. */
export function planView(plan, planId = null) {
  return {
    planId,
    archived: plan.archived,
    binding: plan.binding,
    counts: plan.counts,
    groups: Object.fromEntries(planGroups.map((group) => [group, plan.lines.filter((line) => line.group === group).map(lineView)])),
    students: Object.entries(plan.names).map(([username, names]) => ({ username, ...names, ...(plan.students[username] ?? {}) })),
  };
}

function lineView(line) {
  const view = { id: line.id, username: line.username, row: line.row };
  for (const key of ["after", "via", "reason", "candidates", "pickable", "dependsOn", "linkedLogin", "rowExists"]) {
    if (line[key] !== undefined && line[key] !== null) view[key] = line[key];
  }
  if (view.after) delete view.after.accountId;
  if (line.group === "invite" || line.group === "resend") view.email = line.after?.email;
  return view;
}

// ------------------------------------------------------------------ previews

const previews = new Map(); // planId -> { courseId, owner, plan, expiresAt }

/** Keeps a preview's plan for `planLifetimeMs`, for its course and the session that asked; answers its id. */
export function storePlan(plan, owner) {
  const at = Date.now();
  for (const [id, entry] of previews) if (entry.expiresAt <= at) previews.delete(id);
  const planId = randomUUID();
  previews.set(planId, { courseId: plan.courseId, owner, plan, expiresAt: at + planLifetimeMs });
  return planId;
}

/** The preview `planId` of this course and session; refused when it is gone, expired or another's. */
export function takePlan(courseId, owner, planId) {
  const entry = typeof planId === "string" ? previews.get(planId) : undefined;
  if (!entry || entry.courseId !== courseId || entry.owner !== owner || entry.expiresAt <= Date.now()) {
    throw new ConflictError("exam.errors.submission.planExpired");
  }
  return entry.plan;
}

/** Drops a preview once it was applied. */
export function dropPlan(planId) {
  previews.delete(planId);
}

// ------------------------------------------------------------------ applying

/** The chosen lines of `fresh`: those of `chosen` ids that still read as planned. Answers `{ lines, changed }`. */
function stillValid(fresh, planned) {
  const byId = new Map(fresh.lines.map((line) => [line.id, line]));
  const lines = [];
  const changed = [];
  for (const line of planned) {
    const now = byId.get(line.id);
    if (now && now.group === line.group && JSON.stringify(now.before) === JSON.stringify(line.before) && now.username === line.username) lines.push(now);
    else changed.push(line.id);
  }
  return { lines, changed };
}

/**
 * Applies a plan (design D5). `kind` is `manual` (a teacher confirmed the
 * preview `plan`, with `untick` line ids and `picks` `{ lineId: username }`
 * for "Needs you" rows), or `auto` (only invitations, accepted ones and
 * the fill-ins of rows linked before; design D6). Answers `{ applied,
 * changed, failed, conflicts, state }`; `changed` the lines that no longer
 * read as previewed, `failed` the invitations GitHub refused.
 */
export async function applyPlan(db, courseId, { plan = null, untick = [], picks = {}, kind = "manual", by = null, people = undefined } = {}) {
  const adapter = requireRosterPlatform();
  const course = getCourse(db, courseId);
  if (course.year.closed) throw new ConflictError("exam.errors.years.closed");
  if (!Array.isArray(untick) || untick.some((id) => typeof id !== "string")) throw new InvalidInputError("exam.errors.submission.untickList");
  if (picks === null || typeof picks !== "object" || Array.isArray(picks)) throw new InvalidInputError("exam.errors.submission.pickList");
  const fresh = await buildPlan(db, courseId, { people });
  if (fresh.archived) throw new ConflictError("exam.errors.submission.classroomArchived", { classroom: fresh.binding.classroom });

  let chosen;
  let changed = [];
  const picked = [];
  if (kind === "auto") {
    chosen = fresh.lines.filter((line) => automaticGroups.has(line.group) || (line.group === "fillIn" && !line.dependsOn));
  } else {
    if (!plan) throw new ConflictError("exam.errors.submission.planExpired");
    const skip = new Set(untick);
    const wanted = plan.lines.filter((line) => actionableGroups.includes(line.group) && !skip.has(line.id));
    const valid = stillValid(fresh, wanted);
    changed = valid.changed;
    const ids = new Set(valid.lines.map((line) => line.id));
    chosen = valid.lines.filter((line) => !line.dependsOn || ids.has(line.dependsOn));
    for (const [lineId, username] of Object.entries(picks)) {
      if (typeof username !== "string" || username === "") continue;
      const planned = plan.lines.find((line) => line.id === lineId && line.group === "needsYou" && line.pickable);
      if (!planned) throw new InvalidInputError("exam.errors.submission.pickUnknown", { line: lineId });
      if (!fresh.names[username]) throw new InvalidInputError("exam.errors.submission.pickNotOnRoster", { username });
      const valid = stillValid(fresh, [planned]);
      if (valid.changed.length > 0) {
        changed.push(lineId);
        continue;
      }
      const line = valid.lines[0];
      const accountId = githubIdOf(line.before.github_id);
      picked.push({ id: `pick:${line.rowKey}`, group: "link", username, rowKey: line.rowKey, before: line.before, after: { accountId, login: line.before.username }, via: "pick" });
      const student = { givenName: fresh.names[username].givenName, familyName: fresh.names[username].familyName };
      const after = {};
      if (String(student.givenName ?? "").trim() && line.before.first_name !== student.givenName.trim()) after.first_name = student.givenName.trim();
      if (String(student.familyName ?? "").trim() && line.before.last_name !== student.familyName.trim()) after.last_name = student.familyName.trim();
      if (Object.keys(after).length > 0) picked.push({ id: `fillIn:${line.rowKey}`, group: "fillIn", username, rowKey: line.rowKey, before: line.before, after });
    }
    chosen = [...chosen, ...picked];
  }

  const applied = Object.fromEntries(actionableGroups.map((group) => [group, 0]));
  const conflicts = [];
  const failed = [];
  const students = structuredClone(fresh.students);
  const at = now();

  // 0. A link to the instance's own account (a mistaken pick) is none: it goes, so the student's own row can link.
  if (fresh.self) db.prepare("DELETE FROM platform_account WHERE platform = ? AND lower(login) = ?").run(adapter.id, fresh.self);

  // 1. Links, and logins that changed.
  const linked = [];
  const insert = db.prepare(
    `INSERT INTO platform_account (platform, account_id, username, login, linked_at, linked_by, linked_via) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT DO NOTHING`
  );
  for (const line of chosen) {
    if (!(line.group === "link" || (line.group === "accepted" && line.username))) continue;
    const via = line.group === "accepted" ? "invite" : line.via;
    const { changes } = insert.run(adapter.id, line.after.accountId, line.username, line.after.login ?? "", at, by, via);
    if (changes === 0) {
      conflicts.push(line.id);
      line.skipped = true;
      continue;
    }
    if (line.group === "link") applied.link += 1;
    students[line.username] = { state: "linked", login: line.after.login ?? "" };
    linked.push(line.username);
  }
  const refresh = db.prepare("UPDATE platform_account SET login = ? WHERE platform = ? AND account_id = ?");
  for (const { id, login } of fresh.logins) refresh.run(login, adapter.id, id);

  // 2. Every roster change in one write: fill-ins, folds, pending rows for the invitations about to go out.
  const rosterLines = chosen.filter((line) => !line.skipped && (line.group === "fillIn" || line.group === "accepted" || (line.group === "invite" && !line.rowExists)));
  let written = new Set();
  if (rosterLines.length > 0) {
    written = await adapter.writeRoster(fresh.binding, (rows) => {
      const done = new Set();
      const next = rows.map((row) => ({ ...row }));
      for (const line of rosterLines) {
        if (line.group === "invite") {
          if (next.some((row) => normalizeEmail(row.email) === line.after.email)) {
            done.add(line.id);
            continue;
          }
          next.push({ username: "", first_name: line.after.first_name, last_name: line.after.last_name, email: line.after.email, section: "", github_id: "", role: "student" });
          done.add(line.id);
          continue;
        }
        const index = findRow(next, line.rowKey);
        if (index < 0) continue;
        const row = next[index];
        if (line.group === "fillIn") Object.assign(row, line.after);
        else {
          // The fold fills only what is blank, as Classroom 50 folds (design D2).
          if (!String(row.username ?? "").trim()) row.username = line.after.login;
          if (!githubIdOf(row.github_id)) row.github_id = line.after.accountId;
        }
        done.add(line.id);
      }
      return done.size > 0 ? { rows: next, result: done } : { result: done };
    });
  }
  for (const line of rosterLines) {
    if (!written.has(line.id)) continue;
    if (line.group === "fillIn") applied.fillIn += 1;
    if (line.group === "accepted") {
      applied.accepted += 1;
      if (line.username) students[line.username] = { state: "linked", login: line.after.login };
    }
  }

  // 3. The invitations, one by one; a rate limit stops the rest.
  let stopped = null;
  for (const line of chosen) {
    if (line.group !== "invite" && line.group !== "resend") continue;
    if (line.group === "invite" && !line.rowExists && !written.has(line.id)) continue;
    if (stopped) {
      failed.push({ username: line.username, error: stopped });
      continue;
    }
    try {
      await adapter.inviteByEmail(fresh.binding, line.after.email, { dismiss: line.dismiss ?? [] });
      applied[line.group] += 1;
      students[line.username] = { state: "invited" };
    } catch (error) {
      const failure = asPlatformError(error);
      const reason = { key: failure.key, params: failure.params };
      failed.push({ username: line.username, error: reason });
      if (failure.retryable) stopped = reason;
    }
  }

  // 4. The folded invite teams, now that the roster records them.
  for (const line of rosterLines) {
    if (line.group === "accepted" && written.has(line.id) && line.slug) await adapter.deleteInviteTeam(fresh.binding, line.slug).catch(() => {});
  }

  const appliedIds = new Set(chosen.filter((line) => !line.skipped).map((line) => line.id));
  const waiting = fresh.lines.filter((line) => (actionableGroups.includes(line.group) || line.group === "needsYou") && !appliedIds.has(line.id) && !picked.some((pick) => pick.rowKey === line.rowKey)).length;
  const result = { counts: countsOf(students, waiting), students };
  const error = failed.length > 0 ? failed[0].error : null;
  recordRun(db, courseId, { kind, result, error, firstApplied: kind === "manual" });
  // A student linked now joins their group's team in every group project (`submission-groups`, design D3).
  queueForStudents(db, linked);
  return { applied, changed, failed, conflicts, state: syncState(db, courseId) };
}

// ------------------------------------------------------------------ state

/** Stores a run: when, how, its counts and students, its error; the first manual apply marks the course as synced. */
export function recordRun(db, courseId, { kind, result = null, error = null, firstApplied = false }) {
  if (!hasRosterTables(db)) return;
  const at = now();
  db.prepare(
    `INSERT INTO course_roster_sync (course_id, first_applied_at, last_run_at, last_run_kind, last_result, last_error, waiting)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (course_id) DO UPDATE SET
       first_applied_at = COALESCE(course_roster_sync.first_applied_at, excluded.first_applied_at),
       last_run_at = excluded.last_run_at,
       last_run_kind = excluded.last_run_kind,
       last_result = COALESCE(excluded.last_result, course_roster_sync.last_result),
       last_error = excluded.last_error,
       waiting = COALESCE(?, course_roster_sync.waiting)`
  ).run(
    courseId,
    firstApplied ? at : null,
    at,
    kind,
    result ? JSON.stringify(result) : null,
    error ? JSON.stringify(error) : null,
    result?.counts?.waiting ?? 0,
    result ? result.counts.waiting : null
  );
}

/**
 * The course's sync state for the panel and the roster page: `{ firstAppliedAt,
 * automatic, lastRunAt, lastRunKind, counts, waiting, error, students }`,
 * `error` as `{ key, params }`; all empty for a course never synced.
 */
export function syncState(db, courseId) {
  const row = hasRosterTables(db) ? db.prepare("SELECT * FROM course_roster_sync WHERE course_id = ?").get(courseId) : undefined;
  const result = row?.last_result ? JSON.parse(row.last_result) : null;
  return {
    firstAppliedAt: row?.first_applied_at ?? null,
    automatic: Boolean(row?.first_applied_at),
    lastRunAt: row?.last_run_at ?? null,
    lastRunKind: row?.last_run_kind ?? null,
    counts: result?.counts ?? null,
    waiting: row?.waiting ?? 0,
    error: row?.last_error ? JSON.parse(row.last_error) : null,
    students: result?.students ?? {},
  };
}

/**
 * Removes the link of `username`, a student of the course's class, on the
 * instance's platform. The next sync with preview matches the row again.
 * Refused for a student the course's class never had or who is not linked.
 */
export function removeLink(db, courseId, username) {
  const adapter = requireRosterPlatform();
  const course = getCourse(db, courseId);
  const key = typeof username === "string" ? username.trim().toLowerCase() : "";
  if (!rosterOf(db, course.classId).some((entry) => entry.username === key)) throw new NotFoundError("exam.errors.submission.noLink", { username: key });
  const { changes } = db.prepare("DELETE FROM platform_account WHERE platform = ? AND username = ?").run(adapter.id, key);
  if (changes === 0) throw new NotFoundError("exam.errors.submission.noLink", { username: key });
  const row = db.prepare("SELECT last_result FROM course_roster_sync WHERE course_id = ?").get(courseId);
  if (row?.last_result && !course.year.closed) {
    const result = JSON.parse(row.last_result);
    if (result.students?.[key]) result.students[key] = { state: "missing" };
    result.counts = countsOf(result.students ?? {}, result.counts?.waiting ?? 0);
    db.prepare("UPDATE course_roster_sync SET last_result = ? WHERE course_id = ?").run(JSON.stringify(result), courseId);
  }
  return syncState(db, courseId);
}

// ------------------------------------------------------------------ automatic runs

const locks = new Map(); // courseId -> tail promise
const waitingRuns = new Map(); // courseId -> promise of the run waiting for its turn
const openRuns = new Map(); // courseId -> when opening the panel last started a run

/** Runs `fn` after every earlier sync of the course finished: one sync per course at a time. */
export function exclusive(courseId, fn) {
  const previous = locks.get(courseId) ?? Promise.resolve();
  const run = previous.catch(() => {}).then(fn);
  const tail = run.catch(() => {});
  locks.set(courseId, tail);
  tail.then(() => {
    if (locks.get(courseId) === tail) locks.delete(courseId);
  });
  return run;
}

/**
 * One automatic run of the course (design D6), unless it was never synced
 * by a teacher, is unbound, in a closed year, or the platform offers no roster
 * sync. A failure is stored as the course's last error; it is never thrown.
 */
export async function automaticRun(db, courseId, { people = undefined, kind = "auto" } = {}) {
  try {
    if (!rosterPlatform() || !hasRosterTables(db)) return null;
    const row = db.prepare("SELECT first_applied_at FROM course_roster_sync WHERE course_id = ?").get(courseId);
    if (!row?.first_applied_at) return null;
    const course = getCourse(db, courseId);
    if (course.year.closed || !courseBinding(db, courseId)) return null;
    const outcome = await applyPlan(db, courseId, { kind: "auto", people });
    if (kind !== "auto") db.prepare("UPDATE course_roster_sync SET last_run_kind = ? WHERE course_id = ?").run(kind, courseId);
    return outcome;
  } catch (error) {
    recordFailure(db, courseId, kind, error);
    return null;
  }
}

/** `error` as the stored reason `{ key, params }`: a refusal's own key, a platform failure redacted, anything else as unexpected. */
export function failureReason(error) {
  if (error?.key && !(error instanceof PlatformError)) return { key: error.key, params: error.params ?? {} };
  const failure = asPlatformError(error);
  return { key: failure.key, params: failure.params };
}

/** Stores a failed run as the course's last error; a closed year or a deleted course records nothing. */
function recordFailure(db, courseId, kind, error) {
  try {
    recordRun(db, courseId, { kind, error: failureReason(error) });
  } catch {
    // Nothing to record into.
  }
}

/**
 * A teacher's preview (design D5): the plan built, its states stored as the
 * course's last run, the plan kept for `owner` (the session) for applying.
 * Answers the plan as the dialog shows it, with its `planId`.
 */
export async function previewPlan(db, courseId, owner, options = {}) {
  if (getCourse(db, courseId).year.closed) throw new ConflictError("exam.errors.years.closed");
  return exclusive(courseId, async () => {
    try {
      const plan = await buildPlan(db, courseId, options);
      recordRun(db, courseId, { kind: "preview", result: { counts: plan.counts, students: plan.students } });
      return planView(plan, storePlan(plan, owner));
    } catch (error) {
      recordFailure(db, courseId, "preview", error);
      throw error;
    }
  });
}

/** Applies the preview `planId` of `owner` with `untick` and `picks`, after the course's runs before it. */
export async function applyPreview(db, courseId, owner, { planId, untick = [], picks = {}, by = null, people = undefined } = {}) {
  const plan = takePlan(courseId, owner, planId);
  return exclusive(courseId, async () => {
    try {
      const outcome = await applyPlan(db, courseId, { plan, untick, picks, kind: "manual", by, people });
      dropPlan(planId);
      return outcome;
    } catch (error) {
      if (!(error instanceof InvalidInputError)) recordFailure(db, courseId, "manual", error);
      throw error;
    }
  });
}

/** The retry of the panel: an automatic run now, after the runs before it; its failure is stored and answered. */
export async function retryRun(db, courseId, options = {}) {
  requireRosterPlatform();
  const course = getCourse(db, courseId);
  if (course.year.closed) throw new ConflictError("exam.errors.years.closed");
  if (!courseBinding(db, courseId)) throw new NotFoundError("exam.errors.submission.notBound");
  await exclusive(courseId, () => automaticRun(db, courseId, { ...options, kind: "manual" }));
  return syncState(db, courseId);
}

/**
 * Queues an automatic run of the course after the runs before it. A run
 * still waiting for its turn stands for this one too, so a burst of roster
 * changes gives one run at a time and no more than one behind it.
 */
export function queueAutomaticRun(db, courseId, options = {}) {
  const waiting = waitingRuns.get(courseId);
  if (waiting) return waiting;
  const run = exclusive(courseId, () => {
    waitingRuns.delete(courseId);
    return automaticRun(db, courseId, options);
  });
  waitingRuns.set(courseId, run);
  return run;
}

/** An automatic run because a teacher opened the panel: at most once every `openRunIntervalMs` per course. */
export async function runOnOpen(db, courseId, options = {}) {
  const last = openRuns.get(courseId) ?? 0;
  if (Date.now() - last < openRunIntervalMs) return null;
  const row = hasRosterTables(db) ? db.prepare("SELECT first_applied_at FROM course_roster_sync WHERE course_id = ?").get(courseId) : undefined;
  if (!row?.first_applied_at) return null;
  openRuns.set(courseId, Date.now());
  return queueAutomaticRun(db, courseId, options);
}

/** Resolves once every sync running or queued now has finished, for the checks. */
export async function settled() {
  await new Promise((resolve) => setImmediate(resolve));
  while (locks.size > 0) await Promise.all([...locks.values()]);
}

/** Forgets when the panel last started a run, for the checks. */
export function resetOpenRuns() {
  openRuns.clear();
}

/** The bound courses of a class that a teacher synced before. */
function syncedCourses(db, classId) {
  if (!hasRosterTables(db)) return [];
  return db
    .prepare(
      `SELECT k.id FROM course k
       JOIN course_platform p ON p.course_id = k.id
       JOIN course_roster_sync s ON s.course_id = k.id
       WHERE k.class_id = ? AND s.first_applied_at IS NOT NULL`
    )
    .all(classId)
    .map((row) => row.id);
}

/**
 * Starts the automatic runs on roster changes (design D6): each change of a
 * class's roster queues one run per synced course of the class, after the
 * change committed. Answers the function that stops it.
 */
export function startRosterAutoSync(db, options = {}) {
  return onRosterChange(({ classId }) => {
    setImmediate(() => {
      try {
        if (!rosterPlatform()) return;
        for (const courseId of syncedCourses(db, classId)) queueAutomaticRun(db, courseId, options);
      } catch {
        // The roster change stands, whatever the sync does.
      }
    });
  });
}
