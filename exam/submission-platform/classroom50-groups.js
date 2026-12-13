/**
 * Classroom 50's group-team contract, ported (`submission-groups`, design
 * "Contract"): the team name of a team assignment's group, the
 * `classroom50/group/v1` record its description holds, and the classroom's
 * `teams.json` snapshot - read, changed and encoded as `gh teacher team`
 * writes it (`cli/gh-teacher/internal/configrepo/group_team.go`,
 * `teams_file.go`, `cli/shared/contract/contract.go` at `4c7bf8f`).
 *
 * Nothing here talks to the network. The vendored `group_vectors.json`
 * pins the hash and the names (`test/submission-groups.test.js`).
 */

import { createHash } from "node:crypto";

import { goJson } from "./classroom50-roster.js";

export const groupSchema = "classroom50/group/v1";
export const teamsSchema = "classroom50/teams/v1";
export const groupTeamPrefix = "classroom50-group-";
export const groupHashHexLength = 16;
/** The group size limits of a team assignment (`web/src/types/classroom.ts`). */
export const groupSizeMin = 2;
export const groupSizeMax = 100;

const groupTeamShape = /^classroom50-group-[0-9a-f]{16}-[1-9][0-9]*$/;

/** The first 16 hex digits of sha256(lower(classroom) \0 lower(assignment)) (`GroupTeamHash`). */
export function groupTeamHash(classroom, assignment) {
  const text = `${String(classroom).toLowerCase()}\u0000${String(assignment).toLowerCase()}`;
  return createHash("sha256").update(text, "utf8").digest("hex").slice(0, groupHashHexLength);
}

/** `classroom50-group-<hash>-`, the prefix every team of one assignment starts with. */
export function groupTeamAssignmentPrefix(classroom, assignment) {
  return `${groupTeamPrefix}${groupTeamHash(classroom, assignment)}-`;
}

/** The team name, and slug, of counter `n` (`GroupTeamName`). */
export function groupTeamName(classroom, assignment, n) {
  return `${groupTeamAssignmentPrefix(classroom, assignment)}${n}`;
}

/** Whether `slug` has the full group-team shape. */
export function isGroupTeamSlug(slug) {
  return groupTeamShape.test(String(slug ?? ""));
}

/** The counter of `slug` when it is a team of (classroom, assignment), else null (`ParseGroupTeamCounter`). */
export function groupTeamCounter(slug, classroom, assignment) {
  if (!isGroupTeamSlug(slug)) return null;
  const prefix = groupTeamAssignmentPrefix(classroom, assignment);
  if (!slug.startsWith(prefix)) return null;
  const n = Number(slug.slice(prefix.length));
  return Number.isSafeInteger(n) && n >= 1 ? n : null;
}

/** The description record of a group team, in the exact bytes Go's `json.Marshal` writes; `name` left out when empty. */
export function marshalGroupDescription(classroom, assignment, name = "") {
  return goJson({ schema: groupSchema, classroom, assignment, ...(name ? { name } : {}) });
}

/** A group team's description as `{ classroom, assignment, name }`, or null for anything but a valid v1 record. */
export function parseGroupDescription(description) {
  if (typeof description !== "string" || description.trim() === "") return null;
  let record;
  try {
    record = JSON.parse(description);
  } catch {
    return null;
  }
  if (record?.schema !== groupSchema || typeof record.classroom !== "string" || typeof record.assignment !== "string") return null;
  if (record.classroom === "" || record.assignment === "") return null;
  return { classroom: record.classroom, assignment: record.assignment, name: typeof record.name === "string" ? record.name : "" };
}

/** Whether a record may be trusted for `slug`: its classroom and assignment hash back to it (`VerifyGroupDescription`). */
export function groupRecordMatches(slug, record) {
  return Boolean(record) && groupTeamCounter(slug, record.classroom, record.assignment) !== null;
}

/** How Classroom 50 reads a group's name: the recorded one, else `Group <n>` (`group_membership_cases.json`, `default_name`). */
export function defaultGroupName(recorded, counter) {
  return recorded ? recorded : `Group ${counter}`;
}

// ------------------------------------------------------------------ teams.json

/** The empty snapshot a classroom without `teams.json` reads as. */
export function emptyTeamsFile() {
  return { schema: teamsSchema, assignments: {} };
}

/** `teams.json` parsed; null for a file of another schema or one that is no JSON object (never rewritten). */
export function parseTeamsFile(text) {
  if (text === null || text === undefined) return emptyTeamsFile();
  if (String(text).trim() === "") return null;
  let file;
  try {
    file = JSON.parse(text);
  } catch {
    return null;
  }
  if (file === null || typeof file !== "object" || Array.isArray(file) || file.schema !== teamsSchema) return null;
  if (file.assignments === undefined || file.assignments === null) file.assignments = {};
  if (typeof file.assignments !== "object" || Array.isArray(file.assignments)) return null;
  return file;
}

/** `members` lowercased, trimmed and deduplicated, first seen first (`normalizeTeamRecord`). */
export function normalizeMembers(members) {
  const seen = new Set();
  const out = [];
  for (const member of members ?? []) {
    const login = String(member ?? "").trim().toLowerCase();
    if (login === "" || seen.has(login)) continue;
    seen.add(login);
    out.push(login);
  }
  return out;
}

/**
 * Puts `record` (`{ slug, id, name, members, formation }`) into the bucket of
 * `assignment`, replacing the row of its slug and keeping that row's unknown
 * fields, or appending it (`UpsertTeam`).
 */
export function upsertTeam(file, assignment, record) {
  const bucket = file.assignments[assignment] ?? { teams: [] };
  const teams = Array.isArray(bucket.teams) ? bucket.teams : [];
  const next = { ...record, members: normalizeMembers(record.members) };
  const index = teams.findIndex((team) => team?.slug === record.slug);
  if (index >= 0) {
    const known = new Set(["slug", "id", "name", "members", "formation"]);
    const extra = Object.fromEntries(Object.entries(teams[index]).filter(([key]) => !known.has(key)));
    teams[index] = { ...extra, ...next };
  } else teams.push(next);
  file.assignments[assignment] = { ...bucket, teams };
  return file;
}

/**
 * The rules JSON Schema cannot say, checked before a write (`ValidateTeamsFile`):
 * every slug a team of its bucket's assignment, slugs unique, members disjoint
 * within an assignment. Answers the first problem as text, or null.
 */
export function teamsFileProblem(file, classroom) {
  for (const [assignment, bucket] of Object.entries(file.assignments ?? {})) {
    const slugs = new Set();
    const memberOf = new Map();
    for (const team of bucket?.teams ?? []) {
      if (groupTeamCounter(team?.slug, classroom, assignment) === null) return `${assignment}: team slug "${team?.slug}" does not belong to ${classroom}/${assignment}`;
      if (slugs.has(team.slug)) return `${assignment}: duplicate team slug "${team.slug}"`;
      slugs.add(team.slug);
      for (const member of team.members ?? []) {
        const key = String(member).toLowerCase();
        const other = memberOf.get(key);
        if (other !== undefined && other !== team.slug) return `${assignment}: ${key} is on both "${other}" and "${team.slug}"`;
        memberOf.set(key, team.slug);
      }
    }
  }
  return null;
}

/** An object's keys: the known ones in their order, the rest sorted (Go's struct-then-extra order). */
function inOrder(object, known) {
  const keys = Object.keys(object);
  const first = known.filter((key) => keys.includes(key));
  const rest = keys.filter((key) => !known.includes(key)).sort();
  return Object.fromEntries([...first, ...rest].map((key) => [key, object[key]]));
}

/** A team row as Go encodes `TeamRecord`: `id`, `name` and `formation` left out when empty, `members` lower case and never null. */
function encodedRecord(record) {
  const out = { ...record, members: normalizeMembers(record.members) };
  if (!out.id) delete out.id;
  if (!out.name) delete out.name;
  if (!out.formation) delete out.formation;
  return inOrder(out, ["slug", "id", "name", "members", "formation"]);
}

/**
 * `teams.json` in the bytes `EncodeTeamsFile` writes: the file's known keys
 * first, the assignments sorted by slug as Go orders a map, each record's
 * keys in struct order, two spaces, a trailing newline, HTML not escaped and
 * U+2028/U+2029 escaped as Go's encoder does. Refused with the problem when
 * the file breaks a rule of `teamsFileProblem`.
 */
export function encodeTeamsFile(file, classroom) {
  const problem = teamsFileProblem(file, classroom);
  if (problem) throw new Error(`teams.json: ${problem}`);
  const assignments = Object.fromEntries(
    Object.keys(file.assignments ?? {})
      .sort()
      .map((slug) => {
        const bucket = file.assignments[slug] ?? {};
        return [slug, inOrder({ ...bucket, teams: (bucket.teams ?? []).map(encodedRecord) }, ["teams"])];
      })
  );
  const out = inOrder({ ...file, schema: file.schema || teamsSchema, assignments }, ["schema", "assignments"]);
  return `${JSON.stringify(out, null, 2).replaceAll("\u2028", "\\u2028").replaceAll("\u2029", "\\u2029")}\n`;
}
