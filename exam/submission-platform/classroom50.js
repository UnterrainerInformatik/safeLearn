/**
 * The Classroom 50 adapter (`submission-platform`, design D2, D3, D6, D7).
 *
 * Classroom 50 has no server of its own: a classroom is a directory of the
 * org's `classroom50` repository, holding `classroom.json` and
 * `assignments.json`, which its web app and `gh teacher` edit through the
 * GitHub REST API. This adapter writes those files the way `gh teacher
 * assignment add` (v1.59) does, so all three can edit one classroom side by
 * side:
 *
 *   - `assignments.json` is `{ "schema": "classroom50/assignments/v1",
 *     "assignments": [...] }`, encoded with two spaces and a trailing newline.
 *     A schema this adapter does not know is never written.
 *   - Entries and fields the module does not manage stay as they were read.
 *     Its own entry is marked by its description: where it comes from, who
 *     created it when, course and column, ending in `#<assessment id>`
 *     (older entries: `"safeLearn #<assessment id>"`);
 *     an update changes only `name`, `due` and `due_meta` of it.
 *   - The due date is the day the module names (`spec.date`) at 23:59 in
 *     Vienna, stored in UTC with `due_meta` as the CLI writes it for a
 *     zone-less input. The module gives the day before the column's date for
 *     a homework or project and the column's date for an offline test
 *     (`dueDay` of `submission-window.js`); the adapter does no date
 *     arithmetic of its own.
 *   - No `available_from`: the assignment is reachable by its link only.
 *   - An archived classroom (`active: false`) is refused, as the CLI does.
 *   - A private template of the org gets the classroom's student team (and
 *     its head-TA and TA teams) read access, as the CLI grants it.
 *
 * A module-created assignment is graded in safeLearn, not by autograding:
 * with a template it is `no_autograder`, without one `empty_repo`, with
 * `feedback_pr: false` and `grading: { mode: "off" }` - what the web app
 * writes for "no autograding", and what every assignment in the school's
 * classrooms carries today (design D3).
 */

import { viennaInstant } from "../client/periods.js";
import {
  inviteRecordMatches,
  inviteTeamName,
  isInviteTeamSlug,
  marshalInviteDescription,
  normalizeEmail,
  parseInviteDescription,
  parseRoster,
  provisionalDescription,
  stringifyRoster,
} from "./classroom50-roster.js";
import {
  emptyTeamsFile,
  encodeTeamsFile,
  groupRecordMatches,
  groupSizeMax,
  groupSizeMin,
  groupTeamAssignmentPrefix,
  groupTeamCounter,
  groupTeamName,
  isGroupTeamSlug,
  marshalGroupDescription,
  parseGroupDescription,
  parseTeamsFile,
} from "./classroom50-groups.js";
import { PlatformError } from "./errors.js";

export const configRepo = "classroom50";
export const assignmentsSchema = "classroom50/assignments/v1";
export const acceptOrigin = "https://classroom50.org";
const zone = "Europe/Vienna";

/** GitHub caps repository names at 100 characters and logins at 39; student repos are `<classroom>-<slug>-<login>`. */
const repoNameMax = 100;
const loginMax = 39;
const shortName = /^[a-z0-9][a-z0-9-]{1,99}$/;
const orgName = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;
const repoPart = /^[A-Za-z0-9_.-]{1,100}$/;

/** The order `gh teacher` encodes an entry's known fields in; unknown fields follow, sorted. */
const knownFields = [
  "slug", "name", "description", "template", "due", "due_meta", "available_from", "available_from_meta", "mode", "autograder",
  "max_group_size", "team_formation", "runtime", "tests", "test_defaults", "feedback_pr", "empty_repo", "no_autograder", "init_shim",
  "include_all_branches", "locked", "closed", "allowed_files", "release_assets", "pass_threshold", "grading", "student_permission",
  "submission_mode", "submission_tags", "repo_visibility", "repo_features", "pages", "migrated_from", "renamed_from",
];

/** `entry` with its keys in the CLI's order, so a later CLI write produces no diff. */
function ordered(entry) {
  const keys = Object.keys(entry);
  const known = knownFields.filter((key) => keys.includes(key));
  const extra = keys.filter((key) => !knownFields.includes(key)).sort();
  return Object.fromEntries([...known, ...extra].map((key) => [key, entry[key]]));
}

/**
 * `entry` with `closed: true`, every other key where it was: `closed` goes
 * before the first key the CLI writes after it (or an unknown one), else at
 * the end - so a reopen gives back the entry byte for byte.
 */
function withClosed(entry) {
  const after = new Set(knownFields.slice(knownFields.indexOf("closed") + 1));
  const keys = Object.keys(entry).filter((key) => key !== "closed");
  let at = keys.findIndex((key) => after.has(key) || !knownFields.includes(key));
  if (at < 0) at = keys.length;
  keys.splice(at, 0, "closed");
  return Object.fromEntries(keys.map((key) => [key, key === "closed" ? true : entry[key]]));
}

/** A refusal at a field of the binding or the template. */
function fieldError(field, key, params = {}) {
  const error = new PlatformError(key, params);
  error.field = field;
  return error;
}

/** The longest slug `classroom` leaves room for (design D7). */
export function slugBudget(classroom) {
  return Math.min(repoNameMax, repoNameMax - loginMax - 2 - classroom.length);
}

/**
 * The slug a column's `name` derives (`submission-platform`: "The slug is
 * derived once"): lower case, `ä ö ü ß` as `ae oe ue ss`, other letters with
 * diacritics as their base letter, every run of anything else one `-`, no
 * `-` at either end, cut to `budget`. Null when nothing valid is left.
 */
export function deriveSlug(name, budget = repoNameMax) {
  let slug = String(name ?? "")
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  slug = slug.slice(0, Math.max(0, budget)).replace(/-+$/, "");
  return shortName.test(slug) ? slug : null;
}

/** Whether `slug` is taken in `entries`, case ignored, also as a renamed assignment's old slug. */
function taken(entries, slug) {
  const folded = slug.toLowerCase();
  return entries.some((entry) => String(entry.slug ?? "").toLowerCase() === folded || String(entry.renamed_from ?? "").toLowerCase() === folded);
}

/**
 * `base` if it is free in `entries`, else `base-2`, `base-3`, ... each cut so
 * it stays within `budget` (the CLI's and the web app's `nextAvailableSlug`).
 */
export function availableSlug(entries, base, budget) {
  const trim = (text, length) => text.slice(0, Math.max(0, length)).replace(/-+$/, "");
  const stem = trim(base, budget);
  if (!taken(entries, stem)) return stem;
  for (let n = 2; ; n++) {
    const suffix = `-${n}`;
    const candidate = `${trim(stem, budget - suffix.length)}${suffix}`;
    if (candidate.length <= suffix.length) return null;
    if (!taken(entries, candidate)) return candidate;
  }
}

/** `due` and `due_meta` for the day `date` (`YYYY-MM-DD`) at 23:59 in Vienna, as the CLI stores a zone-less `--due`. */
export function dueFields(date) {
  const input = `${date}T23:59:00`;
  const instant = viennaInstant(date, "23:59");
  const minutes = Math.round((Date.parse(`${input}Z`) - instant.getTime()) / 60000);
  const sign = minutes < 0 ? "-" : "+";
  const pad = (n) => String(n).padStart(2, "0");
  const offset = `${sign}${pad(Math.floor(Math.abs(minutes) / 60))}:${pad(Math.abs(minutes) % 60)}`;
  const due = instant.toISOString().replace(/\.000Z$/, "Z");
  return { due, due_meta: { input, zone, offset, source: "auto-detected" } };
}

/** The accept link of `slug` in the classroom (`web/src/util/acceptLink.ts`). */
export function acceptLink({ org, classroom }, slug, secret = null) {
  const path = `${acceptOrigin}/${org}/${classroom}/assignments/${slug}/accept`;
  return secret ? `${path}?k=${encodeURIComponent(secret)}` : path;
}

/** `assignments.json` parsed; a schema this adapter does not know is refused, never rewritten. */
function parseAssignments(text, path) {
  let file;
  try {
    file = JSON.parse(text);
  } catch {
    throw new PlatformError("exam.errors.submission.fileUnreadable", { path });
  }
  if (file?.schema !== assignmentsSchema) throw new PlatformError("exam.errors.submission.schemaUnknown", { path, schema: String(file?.schema ?? "") });
  if (file.assignments === undefined || file.assignments === null) file.assignments = [];
  if (!Array.isArray(file.assignments)) throw new PlatformError("exam.errors.submission.fileUnreadable", { path });
  return file;
}

function encode(file) {
  return `${JSON.stringify(file, null, 2)}\n`;
}

/** A group size limit within Classroom 50's bounds, at least 2. */
function groupSize(value) {
  const n = Math.trunc(Number(value) || 0);
  return Math.min(groupSizeMax, Math.max(groupSizeMin, n));
}

export function classroom50({ client, log = { warn: () => {} } }) {
  /** The binding as typed: org as written, classroom in lower case; refused at its field. */
  function normalizeBinding(input) {
    const org = typeof input?.org === "string" ? input.org.trim() : "";
    const classroom = typeof input?.classroom === "string" ? input.classroom.trim().toLowerCase() : "";
    if (!orgName.test(org)) throw fieldError("org", "exam.errors.submission.orgFormat");
    if (!shortName.test(classroom)) throw fieldError("classroom", "exam.errors.submission.classroomFormat");
    return { org, classroom };
  }

  /** `owner/repo` (or its GitHub URL) as `{ owner, repo }`; null for none; refused at the field `template`. */
  function normalizeTemplate(input) {
    if (input === undefined || input === null) return null;
    if (typeof input !== "string") throw fieldError("template", "exam.errors.submission.templateFormat");
    const text = input.trim().replace(/^https?:\/\/github\.com\//i, "").replace(/\.git$/i, "").replace(/\/+$/, "");
    if (text === "") return null;
    const [owner, repo, ...rest] = text.split("/");
    if (rest.length > 0 || !orgName.test(owner ?? "") || !repoPart.test(repo ?? "")) throw fieldError("template", "exam.errors.submission.templateFormat");
    return `${owner}/${repo}`;
  }

  /** The default branch of the org's `classroom50` repository; refused when the token cannot see it. */
  async function configBranch(org) {
    const repo = await client.getRepo(org, configRepo);
    if (!repo) throw fieldError("org", "exam.errors.submission.orgNotFound", { org });
    return repo.default_branch || "main";
  }

  /** `classroom.json` of the classroom, parsed; refused when there is none. */
  async function readClassroom({ org, classroom }, branch) {
    const file = await client.getFile(org, configRepo, `${classroom}/classroom.json`, branch);
    if (!file) throw fieldError("classroom", "exam.errors.submission.classroomNotFound", { org, classroom });
    try {
      return JSON.parse(file.text) ?? {};
    } catch {
      throw new PlatformError("exam.errors.submission.fileUnreadable", { path: `${classroom}/classroom.json` });
    }
  }

  /**
   * Checks that the classroom exists in the org's `classroom50` repository,
   * can be read with the instance's token, is not archived and has an
   * `assignments.json` this adapter can write. Answers the binding with the
   * classroom's display name.
   */
  async function checkBinding(input) {
    const binding = normalizeBinding(input);
    const branch = await configBranch(binding.org);
    const meta = await readClassroom(binding, branch);
    if (meta.active === false) throw fieldError("classroom", "exam.errors.submission.classroomArchived", { classroom: binding.classroom });
    const path = `${binding.classroom}/assignments.json`;
    const file = await client.getFile(binding.org, configRepo, path, branch);
    if (!file) throw new PlatformError("exam.errors.submission.fileMissing", { path });
    parseAssignments(file.text, path);
    return { ...binding, name: typeof meta.name === "string" ? meta.name : binding.classroom };
  }

  /**
   * The template `owner/repo` checked as `gh teacher` checks it: visible to
   * the token, marked as a template, with commits, and - when private -
   * inside the org. Answers `{ ref, private }`.
   */
  async function checkTemplate(template, org) {
    const [owner, name] = template.split("/");
    const repo = await client.getRepo(owner, name);
    if (!repo) throw fieldError("template", "exam.errors.submission.templateNotVisible", { template });
    if (!repo.is_template) throw fieldError("template", "exam.errors.submission.templateNotTemplate", { template });
    const inOrg = owner.toLowerCase() === org.toLowerCase();
    if (repo.private && !inOrg) throw fieldError("template", "exam.errors.submission.templatePrivateOutside", { template, org });
    if (!repo.fork && !(repo.size > 0)) {
      const answer = await client.request("GET", `repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/branches?per_page=1`);
      if (answer.status === 404 || (answer.status === 200 && Array.isArray(answer.json) && answer.json.length === 0)) {
        throw fieldError("template", "exam.errors.submission.templateEmpty", { template });
      }
    }
    if (!repo.default_branch) throw fieldError("template", "exam.errors.submission.templateEmpty", { template });
    return { ref: { owner, repo: name, branch: repo.default_branch }, private: Boolean(repo.private) && inOrg };
  }

  /** Read access of `team` on the template, as `gh teacher` grants it; false when the team had it already. */
  async function grantRead(org, team, { owner, repo }) {
    const path = `orgs/${encodeURIComponent(org)}/teams/${encodeURIComponent(team)}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
    const has = await client.request("GET", path);
    if (has.status === 200 || has.status === 204) return false;
    const put = await client.request("PUT", path, { permission: "pull" });
    if (put.status === 204 || put.status === 200) return true;
    throw new PlatformError("exam.errors.submission.templateGrant", { template: `${owner}/${repo}`, team, status: put.status });
  }

  /** The student team, then the head-TA and TA teams, get read on a private template of the org (CLI: `grantClassroomTeamTemplateRead`). */
  async function grantTemplate({ org, classroom }, meta, ref) {
    const team = meta?.team?.slug;
    if (!team) throw new PlatformError("exam.errors.submission.templateNoTeam", { classroom, template: `${ref.owner}/${ref.repo}` });
    await grantRead(org, team, ref);
    for (const role of ["hta", "ta"]) {
      const staff = meta?.teams?.[role]?.slug;
      if (staff !== `classroom50-${classroom}-${role}`) continue;
      try {
        await grantRead(org, staff, ref);
      } catch (error) {
        log.warn(`[exam] Classroom 50: ${org}/${classroom}: the ${role} team got no read on ${ref.owner}/${ref.repo}: ${error.message}`);
      }
    }
  }

  /**
   * Creates or updates the assignment of one column in the classroom.
   *
   * `spec` is `{ slug, name, date, template, marker, description, fallbackSlug }`: `slug`
   * is the one stored for the column, null before its first creation;
   * `date` is the due day (the module's `dueDay`); `template` (`owner/repo`) counts only when
   * the entry is created; `marker` goes into `description` and lets a later
   * try adopt an entry whose answer was lost (design D6) - `description`,
   * when given, is written instead and ends in the marker's reference;
   * `fallbackSlug` is
   * `<kind>-<id>` for a name that derives no slug; `closed` (with the
   * `close` capability) counts only when the entry is created, so an
   * assignment whose date has passed is created closed (`submission-close`).
   * With the `teams` capability (`submission-groups`, design D1, D7):
   * `mode: "team"` creates a team assignment formed by the teacher with
   * `maxGroupSize` (raised on an update, never lowered), and `slugBase`, when
   * given, is the text the slug is derived from instead of `name`.
   *
   * Answers `{ slug, acceptLink, created }`.
   */
  /** Whether an entry's description is the one written for `marker`: the bare marker, or a description ending in its reference. */
  function carriesMarker(description, marker) {
    if (typeof description !== "string" || !marker) return false;
    return description === marker || (description.startsWith("safeLearn / ") && description.endsWith(` · ${marker.replace(/^safeLearn /, "")}`));
  }

  async function upsertAssignment(input, spec) {
    const binding = normalizeBinding(input);
    const { org, classroom } = binding;
    const template = spec.slug ? null : normalizeTemplate(spec.template);
    const branch = await configBranch(org);
    const checked = template ? await checkTemplate(template, org) : null;
    const path = `${classroom}/assignments.json`;
    return client.serialised(`${org.toLowerCase()}/${classroom}`, async () => {
      const meta = await readClassroom(binding, branch);
      if (meta.active === false) throw fieldError("classroom", "exam.errors.submission.classroomArchived", { classroom });
      const result = await client.updateFile(org, configRepo, path, {
        branch,
        message: (outcome) => `[Classroom 50] assignment: ${outcome.created ? "add" : "update"} ${outcome.slug} in ${classroom} (safeLearn)`,
        mutate: (text) => {
          const file = parseAssignments(text, path);
          const entries = file.assignments;
          const due = dueFields(spec.date);
          let index = spec.slug ? entries.findIndex((entry) => entry.slug === spec.slug) : -1;
          let slug = spec.slug;
          if (!slug) {
            index = entries.findIndex((entry) => carriesMarker(entry.description, spec.marker) && entry.name === spec.name);
            if (index >= 0) slug = entries[index].slug;
          }
          if (index >= 0) {
            const entry = entries[index];
            const raised = spec.mode === "team" && entry.mode === "team" && groupSize(spec.maxGroupSize) > (Number(entry.max_group_size) || 0) ? { max_group_size: groupSize(spec.maxGroupSize) } : {};
            // Our own entry's description follows too, so an older one learns the newer form.
            const described = spec.description && carriesMarker(entry.description, spec.marker) ? { description: spec.description } : {};
            const next = ordered({ ...entry, name: spec.name, ...described, ...due, ...raised });
            entries[index] = next;
            return { text: encode(file), result: { slug, created: false, locked: Boolean(next.locked) } };
          }
          if (!slug) {
            const budget = slugBudget(classroom);
            const base = deriveSlug(spec.slugBase ?? spec.name, budget) ?? deriveSlug(spec.fallbackSlug, budget);
            slug = base === null ? null : availableSlug(entries, base, budget);
            if (!slug) throw new PlatformError("exam.errors.submission.noSlug", { classroom });
          }
          entries.push(
            ordered({
              slug,
              name: spec.name,
              description: spec.description ?? spec.marker,
              ...(checked ? { template: checked.ref } : {}),
              ...due,
              mode: spec.mode === "team" ? "team" : "individual",
              autograder: "default",
              ...(spec.mode === "team" ? { max_group_size: groupSize(spec.maxGroupSize), team_formation: "teacher" } : {}),
              feedback_pr: false,
              ...(checked ? { no_autograder: true } : { empty_repo: true }),
              grading: { mode: "off" },
              ...(spec.closed ? { closed: true } : {}),
            })
          );
          return { text: encode(file), result: { slug, created: true, locked: false } };
        },
      });
      if (checked?.private && result.created && !result.locked) await grantTemplate(binding, meta, checked.ref);
      return { slug: result.slug, created: result.created, acceptLink: acceptLink(binding, result.slug, typeof meta.secret === "string" && meta.secret ? meta.secret : null) };
    });
  }

  /**
   * Opens or closes the assignment `slug` (`submission-close`, design D1,
   * D4), as the Classroom 50 web app's close/reopen action writes it
   * (`setAssignmentFlag`): only the entry's `closed` changes - `true`, or the
   * key removed for open, as the CLI omits it when false; an explicit `false`
   * reads as open. `locked`, every other field and entry, and every
   * repository's permissions stay as they are. Read, changed and written with
   * the blob's `sha`, so a concurrent edit is kept; no commit when the entry
   * is in that state already. Refused when the entry is gone. Answers
   * `{ slug, closed, changed }`.
   */
  async function setClosed(input, slug, closed) {
    const binding = normalizeBinding(input);
    const { org, classroom } = binding;
    const branch = await configBranch(org);
    const path = `${classroom}/assignments.json`;
    const wanted = Boolean(closed);
    return client.serialised(`${org.toLowerCase()}/${classroom}`, () =>
      client.updateFile(org, configRepo, path, {
        branch,
        message: `[Classroom 50] ${wanted ? "Close" : "Reopen"} assignment: ${classroom}/${slug} (safeLearn)`,
        mutate: (text) => {
          const file = parseAssignments(text, path);
          const index = file.assignments.findIndex((entry) => entry?.slug === slug);
          if (index < 0) throw new PlatformError("exam.errors.submission.assignmentGone", { slug, classroom });
          const entry = file.assignments[index];
          if ((entry.closed === true) === wanted) return { result: { slug, closed: wanted, changed: false } };
          file.assignments[index] = wanted ? withClosed(entry) : Object.fromEntries(Object.entries(entry).filter(([key]) => key !== "closed"));
          return { text: encode(file), result: { slug, closed: wanted, changed: true } };
        },
      })
    );
  }

  // ---------------------------------------------------------------- roster
  //
  // The `roster` capability (`submission-roster`, design D1, D2): reading and
  // writing `roster.csv`, the org's e-mail invitations, and the classroom's
  // invite teams, as `gh teacher roster invite`/`sync` and the web app do
  // (design D2 lists every call and its order).

  const org$ = (org) => encodeURIComponent(org);
  const rosterPath = (classroom) => `${classroom}/roster.csv`;

  /** `roster.csv` parsed; a file with any problem is refused with the first one, never rewritten. */
  function parsedRoster(text, path) {
    const parsed = parseRoster(text ?? "username,first_name,last_name,email,section,github_id,role\n");
    if (parsed.problems.length > 0) {
      const problem = parsed.problems[0];
      throw new PlatformError("exam.errors.submission.rosterUnreadable", { path, line: problem.line, detail: problem.message });
    }
    return parsed;
  }

  /**
   * The classroom's roster: `{ binding, rows, columns, archived, team }`.
   * `rows` as `parseRoster` reads them, `team` the classroom's student team
   * (`{ id, slug }`), `archived` true for `active: false`. A missing file is
   * an empty roster; an unparseable one is refused.
   */
  async function readRoster(input) {
    const binding = normalizeBinding(input);
    const branch = await configBranch(binding.org);
    const meta = await readClassroom(binding, branch);
    const path = rosterPath(binding.classroom);
    const file = await client.getFile(binding.org, configRepo, path, branch);
    const { rows, columns } = parsedRoster(file?.text ?? null, path);
    return { binding, rows, columns, archived: meta.active === false, team: meta.team ?? null };
  }

  /**
   * Rewrites the roster through `mutate(rows, columns)`, which answers
   * `{ rows, result }` or `{ result }` alone for no change. Read, mutated and
   * written with the blob's `sha`; a concurrent write reads again and
   * mutates again, so it is kept. Refused for an archived classroom and a
   * file it cannot parse. Answers `result`.
   */
  async function writeRoster(input, mutate) {
    const binding = normalizeBinding(input);
    const { org, classroom } = binding;
    const branch = await configBranch(org);
    const path = rosterPath(classroom);
    return client.serialised(`${org.toLowerCase()}/${classroom}`, async () => {
      const meta = await readClassroom(binding, branch);
      if (meta.active === false) throw fieldError("classroom", "exam.errors.submission.classroomArchived", { classroom });
      return client.updateFile(org, configRepo, path, {
        branch,
        create: true,
        message: `[Classroom 50] roster: sync ${classroom} (safeLearn)`,
        mutate: async (text) => {
          const parsed = parsedRoster(text, path);
          const outcome = await mutate(parsed.rows, parsed.columns);
          if (!outcome?.rows) return { result: outcome?.result };
          return { text: stringifyRoster(outcome.rows, parsed.columns), result: outcome.result };
        },
      });
    });
  }

  /** The org's e-mail invitations still pending: `[{ id, email, createdAt }]`, e-mails normalised. */
  async function liveInvitations(org) {
    const items = (await client.paginate(`orgs/${org$(org)}/invitations`)) ?? [];
    return items.filter((item) => !item.login && item.email).map((item) => ({ id: item.id, email: normalizeEmail(item.email), createdAt: item.created_at ?? null }));
  }

  /** The org's failed (expired) e-mail invitations: `[{ id, email, failedAt }]`. */
  async function failedInvitations(org) {
    const items = (await client.paginate(`orgs/${org$(org)}/failed_invitations`)) ?? [];
    return items.filter((item) => item.email).map((item) => ({ id: item.id, email: normalizeEmail(item.email), failedAt: item.failed_at ?? null }));
  }

  /** A team's members as `[{ id, login }]`; null when the team is gone. */
  async function teamMembers(org, slug) {
    const items = await client.paginate(`orgs/${org$(org)}/teams/${encodeURIComponent(slug)}/members`);
    return items === null ? null : items.filter((member) => member?.login).map((member) => ({ id: String(member.id), login: member.login }));
  }

  /**
   * The classroom's invitation state (design D1): `{ live, failed, teams }`.
   * `live` and `failed` are the org's e-mail invitations. `teams` are the
   * classroom's invite teams whose invitation is no longer pending, each
   * `{ slug, email, trusted, members, enrolled }`: `trusted` when its record's
   * e-mail hashes back to its slug (a tampered one is left standing),
   * `enrolled` when its one member is on the classroom's student team - the
   * accepted invitee Classroom 50 would fold.
   */
  async function pendingInvitations(input) {
    const binding = normalizeBinding(input);
    const { org, classroom } = binding;
    const branch = await configBranch(org);
    const meta = await readClassroom(binding, branch);
    const [live, failed, allTeams] = await Promise.all([liveInvitations(org), failedInvitations(org), client.paginate(`orgs/${org$(org)}/teams`)]);
    const liveSlugs = new Set(live.map((invitation) => inviteTeamName(classroom, invitation.email)));
    const candidates = (allTeams ?? []).filter((team) => isInviteTeamSlug(team.slug) && !liveSlugs.has(team.slug));
    const teams = [];
    let enrolledIds = null;
    for (const candidate of candidates) {
      const answer = await client.request("GET", `orgs/${org$(org)}/teams/${encodeURIComponent(candidate.slug)}`);
      if (answer.status === 404) continue;
      if (answer.status !== 200) throw client.unexpected(answer);
      const record = parseInviteDescription(answer.json?.description);
      if (!record || record.classroom !== classroom) continue;
      const members = (await teamMembers(org, candidate.slug)) ?? [];
      const trusted = inviteRecordMatches(candidate.slug, record, classroom);
      let enrolled = false;
      if (trusted && members.length === 1 && meta.team?.slug) {
        enrolledIds ??= new Set(((await teamMembers(org, meta.team.slug)) ?? []).map((member) => member.id));
        enrolled = enrolledIds.has(members[0].id);
      }
      teams.push({ slug: candidate.slug, email: normalizeEmail(record.email), trusted, members, enrolled });
    }
    return { live, failed, teams };
  }

  let actorLogin = null;
  /** The token's own login, to drop it from an invite team GitHub put it on. */
  async function actor() {
    if (actorLogin) return actorLogin;
    const answer = await client.request("GET", "user");
    if (answer.status !== 200 || !answer.json?.login) throw client.unexpected(answer);
    actorLogin = answer.json.login;
    return actorLogin;
  }

  /** PATCHes the invite team and answers the team GitHub returns. */
  async function patchTeam(org, slug, body) {
    const answer = await client.request("PATCH", `orgs/${org$(org)}/teams/${encodeURIComponent(slug)}`, body);
    if (answer.status !== 200) throw client.unexpected(answer);
    return answer.json;
  }

  /**
   * The invite team of `email`, created secret with the provisional
   * description or adopted, the acting account dropped and the team proven
   * empty, then the record written (design D2, steps 2 to 5). Answers
   * `{ id, slug, created }`.
   */
  async function ensureInviteTeam(org, classroom, email) {
    const name = inviteTeamName(classroom, email);
    let created = true;
    let answer = await client.request("POST", `orgs/${org$(org)}/teams`, {
      name,
      privacy: "secret",
      description: provisionalDescription,
      notification_setting: "notifications_disabled",
    });
    if (answer.status === 422) {
      created = false;
      answer = await client.request("GET", `orgs/${org$(org)}/teams/${name}`);
    }
    if (answer.status !== 200 && answer.status !== 201) throw client.unexpected(answer);
    let team = { ...answer.json, slug: answer.json?.slug || name };
    if (team.privacy !== "secret") team = { ...(await patchTeam(org, team.slug, { privacy: "secret" })), slug: team.slug };
    if (team.privacy !== "secret") throw new PlatformError("exam.errors.submission.inviteTeamNotSecret", { team: team.slug });
    const drop = await client.request("DELETE", `orgs/${org$(org)}/teams/${encodeURIComponent(team.slug)}/memberships/${encodeURIComponent(await actor())}`);
    if (drop.status !== 204 && drop.status !== 404 && drop.status !== 200) throw client.unexpected(drop);
    const left = (await teamMembers(org, team.slug)) ?? [];
    if (left.length > 0) throw new PlatformError("exam.errors.submission.inviteTeamNotEmpty", { team: team.slug, count: left.length });
    const recorded = await patchTeam(org, team.slug, { privacy: "secret", description: marshalInviteDescription(classroom, email) });
    if (recorded?.privacy !== "secret") throw new PlatformError("exam.errors.submission.inviteTeamNotSecret", { team: team.slug });
    return { id: recorded.id ?? team.id, slug: team.slug, created };
  }

  /** Deletes an invite team (only one of the exact invite shape); a team already gone counts as deleted. */
  async function deleteInviteTeam(input, slug) {
    const { org } = normalizeBinding(input);
    if (!isInviteTeamSlug(slug)) return false;
    const answer = await client.request("DELETE", `orgs/${org$(org)}/teams/${encodeURIComponent(slug)}`);
    if (answer.status === 204 || answer.status === 404 || answer.status === 200) return true;
    throw client.unexpected(answer);
  }

  /**
   * Invites `email` to the org and the classroom as Classroom 50 does
   * (design D2, steps 1 to 7): the invite team, then the invitation carrying
   * the classroom's team and the invite team, then the failed records of the
   * address (`dismiss`, ids from `pendingInvitations`) dismissed. A failure
   * other than a rate limit deletes a team this call created. Answers
   * `{ state: "invited" | "already", team }`. The roster row is the caller's.
   */
  async function inviteByEmail(input, email, { dismiss = [] } = {}) {
    const binding = normalizeBinding(input);
    const { org, classroom } = binding;
    const address = normalizeEmail(email);
    if (!address) throw new PlatformError("exam.errors.submission.noEmail", {});
    const branch = await configBranch(org);
    const meta = await readClassroom(binding, branch);
    if (meta.active === false) throw fieldError("classroom", "exam.errors.submission.classroomArchived", { classroom });
    const classroomTeam = Number(meta.team?.id);
    if (!(classroomTeam > 0)) throw new PlatformError("exam.errors.submission.classroomNoTeam", { classroom });
    const team = await ensureInviteTeam(org, classroom, address);
    let answer;
    try {
      answer = await client.request("POST", `orgs/${org$(org)}/invitations`, { email: address, role: "direct_member", team_ids: [classroomTeam, Number(team.id)] });
    } catch (error) {
      if (team.created && !error.retryable) await deleteInviteTeam(binding, team.slug).catch(() => {});
      throw error;
    }
    let state = "invited";
    if (answer.status !== 201 && answer.status !== 200) {
      const detail = [answer.json?.message, ...(answer.json?.errors ?? []).map((item) => item?.message ?? "")].join(" ");
      const limited = answer.status === 422 && /limit/i.test(detail);
      const already = answer.status === 422 && !limited && /already|member/i.test(detail);
      if (team.created && !limited) await deleteInviteTeam(binding, team.slug).catch(() => {});
      if (limited) throw new PlatformError("exam.errors.submission.invitationLimit", {}, { retryable: true });
      if (!already) throw client.unexpected(answer);
      state = "already";
    }
    for (const id of dismiss) {
      await client.request("DELETE", `orgs/${org$(org)}/invitations/${encodeURIComponent(id)}`).catch(() => {});
    }
    return { state, team: team.slug };
  }

  // ----------------------------------------------------------------- teams
  //
  // The `teams` capability (`submission-groups`, design D10 and "Contract"):
  // a team assignment's group teams, made and changed as `gh teacher team
  // create/add/remove` does, and the classroom's `teams.json` snapshot.

  const teamsPath = (classroom) => `${classroom}/teams.json`;

  /**
   * Raises `max_group_size` of the team assignment `slug` to `maxGroupSize`
   * when it is lower; never lowers it. Read, changed and written with the
   * blob's `sha`. Answers the limit the entry has now.
   */
  async function ensureTeamAssignment(input, slug, { maxGroupSize }) {
    const binding = normalizeBinding(input);
    const { org, classroom } = binding;
    const branch = await configBranch(org);
    const path = `${classroom}/assignments.json`;
    const wanted = groupSize(maxGroupSize);
    return client.serialised(`${org.toLowerCase()}/${classroom}`, () =>
      client.updateFile(org, configRepo, path, {
        branch,
        message: `[Classroom 50] assignment: update ${slug} in ${classroom} (safeLearn)`,
        mutate: (text) => {
          const file = parseAssignments(text, path);
          const index = file.assignments.findIndex((entry) => entry?.slug === slug);
          if (index < 0) throw new PlatformError("exam.errors.submission.assignmentGone", { slug, classroom });
          const entry = file.assignments[index];
          if (entry.mode !== "team") throw new PlatformError("exam.errors.submission.notTeamAssignment", { slug, classroom });
          const current = Number(entry.max_group_size) || 0;
          if (current >= wanted) return { result: current };
          file.assignments[index] = ordered({ ...entry, max_group_size: wanted });
          return { text: encode(file), result: wanted };
        },
      })
    );
  }

  /** The org's teams of the assignment `slug`'s namespace, as GitHub lists them. */
  async function namespaceTeams(org, classroom, slug) {
    const prefix = groupTeamAssignmentPrefix(classroom, slug);
    return ((await client.paginate(`orgs/${org$(org)}/teams`)) ?? []).filter((team) => isGroupTeamSlug(team?.slug) && team.slug.startsWith(prefix));
  }

  /**
   * The live group teams of the assignment `slug`, by counter: `[{ id, slug,
   * counter, name, trusted, members: [{ id, login }] }]`. `trusted` when the
   * description's record hashes back to the slug (`VerifyGroupDescription`);
   * `name` is the recorded display name, empty for an untrusted record.
   */
  async function liveGroupTeams(input, slug) {
    const { org, classroom } = normalizeBinding(input);
    const out = [];
    for (const team of await namespaceTeams(org, classroom, slug)) {
      const counter = groupTeamCounter(team.slug, classroom, slug);
      if (counter === null) continue;
      const record = parseGroupDescription(team.description);
      const trusted = groupRecordMatches(team.slug, record) && record.classroom === classroom && record.assignment === slug;
      const members = await teamMembers(org, team.slug);
      if (members === null) continue;
      out.push({ id: team.id, slug: team.slug, counter, name: trusted ? record.name : "", trusted, members });
    }
    return out.sort((a, b) => a.counter - b.counter);
  }

  /**
   * Creates the next free group team of the assignment `slug` (`CreateGroupTeam`):
   * secret, notifications off, its description the group record with `name`.
   * A 422 means another team holds the counter - one this token may not see -
   * so the next is tried, at most 50 times. The token's own account, which
   * GitHub puts on the team as maintainer, is dropped from it. Answers
   * `{ id, slug, counter }`.
   */
  async function createGroupTeam(input, slug, { name = "" } = {}) {
    const { org, classroom } = normalizeBinding(input);
    const description = marshalGroupDescription(classroom, slug, name);
    const taken = new Set((await namespaceTeams(org, classroom, slug)).map((team) => groupTeamCounter(team.slug, classroom, slug)));
    const next = (from) => {
      let n = from;
      while (taken.has(n)) n += 1;
      return n;
    };
    let counter = next(1);
    for (let attempt = 0; attempt < 50; attempt++) {
      const teamName = groupTeamName(classroom, slug, counter);
      const answer = await client.request("POST", `orgs/${org$(org)}/teams`, { name: teamName, privacy: "secret", notification_setting: "notifications_disabled", description });
      if (answer.status === 422) {
        taken.add(counter);
        counter = next(counter + 1);
        continue;
      }
      if (answer.status !== 201 && answer.status !== 200) throw client.unexpected(answer);
      const created = { id: answer.json?.id ?? null, slug: answer.json?.slug || teamName, counter };
      const drop = await client.request("DELETE", `orgs/${org$(org)}/teams/${encodeURIComponent(created.slug)}/memberships/${encodeURIComponent(await actor())}`);
      if (drop.status !== 204 && drop.status !== 404 && drop.status !== 200) log.warn(`[exam] Classroom 50: ${org}: could not drop the token's account from ${created.slug} (${drop.status})`);
      return created;
    }
    throw new PlatformError("exam.errors.submission.teamCounter", { classroom, slug });
  }

  /** Writes `name` as the display name of the group team `teamSlug`: its description record, derived anew. */
  async function setGroupTeamName(input, slug, teamSlug, name) {
    const { org, classroom } = normalizeBinding(input);
    await patchTeam(org, teamSlug, { description: marshalGroupDescription(classroom, slug, name) });
  }

  /** Puts `login` on the group team `teamSlug` as a member; idempotent (`AddGroupTeamMember`). */
  async function addMember(input, teamSlug, login) {
    const { org } = normalizeBinding(input);
    const answer = await client.request("PUT", `orgs/${org$(org)}/teams/${encodeURIComponent(teamSlug)}/memberships/${encodeURIComponent(login)}`, { role: "member" });
    if (answer.status === 200 || answer.status === 201 || answer.status === 204) return;
    if (answer.status === 403) throw new PlatformError("exam.errors.submission.teamMembershipRefused", { team: teamSlug, login });
    throw client.unexpected(answer);
  }

  /** Takes `login` off the group team `teamSlug`; one not on it counts as removed (`RemoveGroupTeamMember`). */
  async function removeMember(input, teamSlug, login) {
    const { org } = normalizeBinding(input);
    const answer = await client.request("DELETE", `orgs/${org$(org)}/teams/${encodeURIComponent(teamSlug)}/memberships/${encodeURIComponent(login)}`);
    if (answer.status === 204 || answer.status === 200 || answer.status === 404) return;
    if (answer.status === 403) throw new PlatformError("exam.errors.submission.teamMembershipRefused", { team: teamSlug, login });
    throw client.unexpected(answer);
  }

  /**
   * Rewrites the classroom's `teams.json` through `mutate(file)`, which
   * changes the parsed file in place and answers whether it changed. Read,
   * mutated and written with the blob's `sha`; a concurrent write reads again
   * and mutates again, so it is kept. A missing file starts empty; one of
   * another schema is refused, never rewritten; a result that breaks the
   * file's rules is refused. One commit, or none when nothing changed.
   */
  async function writeTeamsSnapshot(input, mutate) {
    const binding = normalizeBinding(input);
    const { org, classroom } = binding;
    const branch = await configBranch(org);
    const path = teamsPath(classroom);
    return client.serialised(`${org.toLowerCase()}/${classroom}`, () =>
      client.updateFile(org, configRepo, path, {
        branch,
        create: true,
        message: `[Classroom 50] team: sync ${classroom} (safeLearn)`,
        mutate: (text) => {
          const file = text === null ? emptyTeamsFile() : parseTeamsFile(text);
          if (!file) throw new PlatformError("exam.errors.submission.teamsUnreadable", { path });
          if (!mutate(file)) return { result: false };
          let encoded;
          try {
            encoded = encodeTeamsFile(file, classroom);
          } catch (error) {
            throw new PlatformError("exam.errors.submission.teamsInvalid", { path, detail: error.message });
          }
          return text === encoded ? { result: false } : { text: encoded, result: true };
        },
      })
    );
  }

  /** The classroom's `teams.json` parsed, the empty snapshot when there is none. */
  async function readTeamsSnapshot(input) {
    const { org, classroom } = normalizeBinding(input);
    const branch = await configBranch(org);
    const file = await client.getFile(org, configRepo, teamsPath(classroom), branch);
    const parsed = file ? parseTeamsFile(file.text) : emptyTeamsFile();
    if (!parsed) throw new PlatformError("exam.errors.submission.teamsUnreadable", { path: teamsPath(classroom) });
    return parsed;
  }

  /** The binding as a line for a page or a tool: `org / classroom`. */
  function describeBinding(binding) {
    return `${binding.org} / ${binding.classroom}`;
  }

  return {
    id: "classroom50",
    label: "Classroom 50",
    capabilities: new Set(["assignments", "roster", "close", "teams"]),
    normalizeBinding,
    normalizeTemplate,
    checkBinding,
    upsertAssignment,
    setClosed,
    describeBinding,
    readRoster,
    pendingInvitations,
    writeRoster,
    inviteByEmail,
    deleteInviteTeam,
    ensureTeamAssignment,
    liveGroupTeams,
    createGroupTeam,
    setGroupTeamName,
    addMember,
    removeMember,
    writeTeamsSnapshot,
    readTeamsSnapshot,
  };
}
