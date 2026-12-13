/**
 * Classroom 50's roster contract, ported (`submission-roster`, design D2):
 * the `roster.csv` layer and the invite-team protocol, byte for byte as the
 * Classroom 50 web app (`web/src/util/{rosterCsv,csv,inviteTeam}.ts`) and its
 * CLI (`configrepo/{students_csv,invite_team}.go`) write them at `4c7bf8f`.
 * Pure functions, no GitHub: `classroom50.js` reads and writes with them.
 *
 * The shared vectors of both tools pin this port too
 * (`test/fixtures/classroom50/`). A vector that fails means the port is
 * wrong, not the vector.
 *
 * `roster.csv`:
 *   - Columns are matched by their trimmed header name. At least one identity
 *     column (`github_id`, `username`, `email`) must be there. A duplicate name
 *     or an extra name starting with a formula trigger refuses the file.
 *   - A row is kept when `username`, `github_id`, `email`, `first_name` or
 *     `last_name` is not blank. A row one cell short is padded; any other
 *     width refuses the file for rewriting.
 *   - Canonical cells are trimmed and lose the formula guard on read; extra
 *     cells only lose the guard. `github_id` is never guarded.
 *   - Writing emits the seven canonical columns, then the extra columns in
 *     file order, with the guard on every cell but `github_id`, quoted as
 *     Papa 5 quotes, `\n` line ends and a final `\n`.
 */

import { createHash } from "node:crypto";

export const rosterColumns = Object.freeze(["username", "first_name", "last_name", "email", "section", "github_id", "role"]);
const identityColumns = ["github_id", "username", "email"];
const guarded = new Set(["username", "first_name", "last_name", "email", "section", "role"]);
/** The roles a staff row records; such rows are never read as students (`submission-roster`). */
export const staffRoles = Object.freeze(["teacher", "hta", "ta"]);

export const inviteSchema = "classroom50/invite/v1";
export const inviteTeamPrefix = "invite-";
export const inviteHashHexLength = 16;
/** What an invite team carries while its invitation is still being prepared (contract `InviteProvisionalDescription`). */
export const provisionalDescription = "classroom50: preparing invite";
const teamSchema = "classroom50/team/v1";
const inviteSlugShape = new RegExp(`^${inviteTeamPrefix}[0-9a-f]{${inviteHashHexLength}}$`);

const formulaLead = /^[=+\-@\t\r]/;
const headerEdge = /^[\s\u0085]+|[\s\u0085]+$/g;
const bom = "﻿";

// ------------------------------------------------------------------ cells

/** The formula guard: `'` before a cell a spreadsheet would run. Idempotent. */
export function guardCell(value) {
  if (!value) return value;
  if (value.startsWith("'") && formulaLead.test(value.slice(1))) return value;
  return formulaLead.test(value) ? `'${value}` : value;
}

/** The guard taken off again: only the exact `'<trigger>` shape, so a typed apostrophe stays. */
export function unguardCell(value) {
  return value.startsWith("'") && formulaLead.test(value.slice(1)) ? value.slice(1) : value;
}

/** A header name as both tools read it: trimmed of whitespace, U+0085 and U+FEFF. */
export function trimHeaderName(name) {
  return String(name).replace(headerEdge, "");
}

/** A cell as Papa 5 writes it: quoted when it holds a delimiter, quote, line break or BOM, or starts or ends with a space. */
function quoteCell(value) {
  const text = String(value ?? "");
  const escaped = text.replace(/"/g, '""');
  const needs = /[\r\n",]/.test(text) || text.includes(bom) || text.startsWith(" ") || text.endsWith(" ");
  return needs ? `"${escaped}"` : escaped;
}

// ------------------------------------------------------------------ records

/**
 * `text` split into records (RFC 4180: quoted cells, `""` inside them, `\n`,
 * `\r\n` or `\r` between records). Answers `{ records, problem }`; `problem`
 * names a quote that never closes or text after a closing quote.
 */
function splitRecords(text) {
  const records = [];
  let record = [];
  let cell = "";
  let quoted = false;
  let wasQuoted = false;
  let problem = null;
  let line = 1;
  const endCell = () => {
    record.push(cell);
    cell = "";
    wasQuoted = false;
  };
  const endRecord = () => {
    endCell();
    records.push({ cells: record, line });
    record = [];
  };
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = false;
          wasQuoted = true;
        }
      } else {
        if (char === "\n") line++;
        cell += char;
      }
      continue;
    }
    if (char === '"' && cell === "" && !wasQuoted) {
      quoted = true;
      continue;
    }
    if (char === ",") {
      endCell();
      continue;
    }
    if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      endRecord();
      line++;
      continue;
    }
    if (wasQuoted || char === '"') problem ??= { line, message: "a quote in the middle of a cell" };
    cell += char;
  }
  if (quoted) problem ??= { line, message: "a quote that never closes" };
  if (cell !== "" || record.length > 0 || wasQuoted) endRecord();
  return { records, problem };
}

// ------------------------------------------------------------------ reading

/**
 * `roster.csv` read as the web app reads it for a rewrite (`parseRosterCsv`,
 * `parseRosterForRewrite`). Answers `{ rows, columns, problems }`: `rows` the
 * kept rows, each `{ username, first_name, last_name, email, section,
 * github_id, role, extra, line }`; `columns` the header a rewrite emits;
 * `problems` every reason the file must not be rewritten, `[]` for a clean one.
 */
export function parseRoster(text) {
  const source = String(text ?? "").startsWith(bom) ? String(text).slice(1) : String(text ?? "");
  const { records, problem } = splitRecords(source);
  const problems = problem ? [problem] : [];
  // Greedy skip of empty lines, as the web reads: a record whose every cell is blank is no record.
  const meaningful = records.filter((record) => record.cells.some((cell) => cell.trim() !== ""));
  if (meaningful.length === 0) return { rows: [], columns: [...rosterColumns], problems: [{ line: 1, message: "the file has no header" }] };
  const [head, ...body] = meaningful;
  const header = head.cells.map(trimHeaderName);
  const extras = [];
  const seen = new Set();
  for (const name of header) {
    if (seen.has(name)) problems.push({ line: head.line, message: `the column ${name} appears twice` });
    seen.add(name);
    if (rosterColumns.includes(name)) continue;
    if (name !== "" && formulaLead.test(name)) problems.push({ line: head.line, message: `the column ${name} starts like a formula` });
    extras.push(name);
  }
  if (!identityColumns.some((name) => header.includes(name))) problems.push({ line: head.line, message: "the header has none of github_id, username, email" });
  const width = header.length;
  const rows = [];
  for (const record of body) {
    const cells = record.cells;
    if (cells.length !== width && cells.length !== width - 1) {
      problems.push({ line: record.line, message: `the row has ${cells.length} cells, the header ${width}` });
      continue;
    }
    const raw = (name) => {
      const index = header.indexOf(name);
      return index >= 0 ? cells[index] ?? "" : "";
    };
    const row = { line: record.line };
    for (const name of rosterColumns) row[name] = name === "github_id" ? raw(name).trim() : unguardCell(raw(name).trim());
    if (extras.length > 0) row.extra = Object.fromEntries(extras.map((name) => [name, unguardCell(raw(name))]));
    if (keepsRow(row)) rows.push(row);
  }
  return { rows, columns: [...rosterColumns, ...extras], problems };
}

/** The keep rule of both tools (`roster_row_cases.json`). */
export function keepsRow(row) {
  return ["username", "github_id", "email", "first_name", "last_name"].some((name) => String(row[name] ?? "").trim() !== "");
}

// ------------------------------------------------------------------ writing

/** `rows` as `roster.csv` under `columns` (as `parseRoster` answered them), as the web app writes it (`stringifyStudentsCsv`). */
export function stringifyRoster(rows, columns = rosterColumns) {
  const extras = columns.filter((name) => !rosterColumns.includes(name));
  const header = [...rosterColumns, ...extras];
  const lines = [header.map(quoteCell).join(",")];
  for (const input of rows) {
    const row = {};
    for (const name of rosterColumns) row[name] = name === "github_id" ? String(input[name] ?? "").trim() : unguardCell(String(input[name] ?? "").trim());
    if (!keepsRow(row)) continue;
    const cells = rosterColumns.map((name) => (guarded.has(name) ? guardCell(row[name]) : row[name]));
    for (const name of extras) cells.push(guardCell(unguardCell(String(input.extra?.[name] ?? ""))));
    lines.push(cells.map(quoteCell).join(","));
  }
  return `${lines.join("\n")}\n`;
}

// ------------------------------------------------------------------ rows

/** A `github_id` cell as an account id (a run of digits, positive, at most 2^53-1), else null (`resolveGitHubId`). */
export function githubIdOf(cell) {
  const text = String(cell ?? "").trim();
  if (!/^\d+$/.test(text)) return null;
  const id = Number(text);
  return id > 0 && Number.isSafeInteger(id) ? String(id) : null;
}

/** Whether the row records a staff role. */
export function isStaffRow(row) {
  return staffRoles.includes(String(row.role ?? "").trim().toLowerCase());
}

/** Whether the row is a pending e-mail invitation: no username, no usable id, an address (`IsPendingEmailInvite`). */
export function isPendingRow(row) {
  return String(row.username ?? "").trim() === "" && githubIdOf(row.github_id) === null && normalizeEmail(row.email) !== "";
}

// ------------------------------------------------------------------ invite teams

/** The single e-mail normalisation of hash and record: trimmed, lower case. */
export function normalizeEmail(email) {
  return String(email ?? "").trim().toLowerCase();
}

/** `invite-<sha256(classroom \0 email)[:16]>`, the invite team's name and slug. */
export function inviteTeamName(classroom, email) {
  const hex = createHash("sha256").update(`${classroom}\u0000${normalizeEmail(email)}`, "utf8").digest("hex");
  return `${inviteTeamPrefix}${hex.slice(0, inviteHashHexLength)}`;
}

/** Whether `slug` has the exact shape of an invite team (a human team "Invite Only" does not). */
export function isInviteTeamSlug(slug) {
  return inviteSlugShape.test(String(slug ?? ""));
}

/** JSON as Go's `json.Marshal` writes it: `JSON.stringify` plus the escapes of `< > &` and U+2028/U+2029. */
export function goJson(value) {
  return JSON.stringify(value)
    .replaceAll("<", "\\u003c")
    .replaceAll(">", "\\u003e")
    .replaceAll("&", "\\u0026")
    .replaceAll(" ", "\\u2028")
    .replaceAll(" ", "\\u2029");
}

/** The `classroom50/invite/v1` record of an invite team's description, in the exact bytes both tools write. */
export function marshalInviteDescription(classroom, email) {
  return goJson({ schema: inviteSchema, email: normalizeEmail(email), classroom });
}

/** An invite team's description as `{ email, classroom }`, or null for anything but a valid v1 record. */
export function parseInviteDescription(description) {
  if (typeof description !== "string" || description.trim() === "") return null;
  let record;
  try {
    record = JSON.parse(description);
  } catch {
    return null;
  }
  if (record?.schema !== inviteSchema || typeof record.email !== "string" || typeof record.classroom !== "string") return null;
  if (record.email === "" || record.classroom === "") return null;
  return { email: record.email, classroom: record.classroom };
}

/**
 * Whether a team's record may be trusted: its e-mail hashes back to its
 * slug for this classroom. The accepted invitee can edit their own team's
 * description, so a record that fails is left standing and never folded.
 */
export function inviteRecordMatches(slug, record, classroom) {
  return Boolean(record) && record.classroom === classroom && inviteTeamName(classroom, record.email) === slug;
}

/** A classroom team's `classroom50/team/v1` description (`MarshalTeamDescription`); pins the escaping of `team_description_cases.json`. */
export function marshalTeamDescription({ name = "", term = "", secret = "", pages_base_url: pages = "", active = true }) {
  const record = { schema: teamSchema };
  if (name) record.name = name;
  if (term) record.term = term;
  if (secret) record.secret = secret;
  if (pages && /^https:\/\/[^\s/]+/.test(pages)) record.pages_base_url = pages;
  if (active === false) record.active = false;
  return goJson(record);
}
