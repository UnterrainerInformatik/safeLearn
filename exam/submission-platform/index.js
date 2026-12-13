/**
 * The submission platform seam (`submission-platform`, design D1, D4): the
 * one place the exam module asks whether the instance has a platform for
 * handing in work as repositories, and which one.
 *
 * The operator names the platform and its credential in the server's
 * environment, once per instance:
 *
 *   SUBMISSION_PLATFORM=classroom50
 *   CLASSROOM50_TOKEN=<GitHub token>
 *
 * `configurePlatform()` reads them once at start-up. `platform()` answers
 * `null` - no platform, or a name the server does not know - or the adapter:
 *
 *   { id, label, capabilities: Set,
 *     normalizeBinding(input), checkBinding(binding),
 *     upsertAssignment(binding, spec), describeBinding(binding),
 *     // with the capability "roster" (`classroom50-roster-sync`):
 *     readRoster(binding), writeRoster(binding, change),
 *     pendingInvitations(binding), inviteByEmail(binding, email, options),
 *     deleteInviteTeam(binding, slug),
 *     // with the capability "close" (`submission-close`):
 *     setClosed(binding, slug, closed),
 *     // with the capability "teams" (`submission-groups`): upsertAssignment
 *     // takes `mode: "team"` and `maxGroupSize`, and
 *     ensureTeamAssignment(binding, slug, { maxGroupSize }),
 *     liveGroupTeams(binding, slug), createGroupTeam(binding, slug, { name }),
 *     setGroupTeamName(binding, slug, teamSlug, name),
 *     addMember(binding, teamSlug, login), removeMember(binding, teamSlug, login),
 *     writeTeamsSnapshot(binding, mutate), readTeamsSnapshot(binding) }
 *
 * Later changes add capabilities (listing submissions)
 * and their methods; the UI and MCP offer an action only while
 * `capabilities` has it.
 *
 * The credential lives only in the adapter's closure. Every message that
 * leaves the adapter goes through `redact`, which replaces it with `***`.
 */

import { classroom50 } from "./classroom50.js";
import { PlatformError } from "./errors.js";
import { githubClient } from "./github.js";

export { PlatformError };

let configured = null;
const secrets = new Set();

/** `text` with every configured credential replaced by `***`. */
export function redact(text) {
  let out = String(text ?? "");
  for (const secret of secrets) {
    if (secret) out = out.split(secret).join("***");
  }
  return out;
}

/** `error` as a `PlatformError`, its parameters redacted; anything unexpected becomes `unexpected`. */
export function asPlatformError(error) {
  if (error instanceof PlatformError) {
    const params = Object.fromEntries(Object.entries(error.params).map(([name, value]) => [name, typeof value === "string" ? redact(value) : value]));
    return new PlatformError(error.key, params, { retryable: error.retryable });
  }
  return new PlatformError("exam.errors.submission.unexpected", { detail: redact(error?.message ?? error) });
}

/**
 * Reads the configuration once and keeps the adapter, or null. A platform the
 * server does not know is logged and treated as none. `fetch` and the API's
 * base URL can be replaced for the checks (`CLASSROOM50_API_URL` points the
 * test server at a fake GitHub); a deployment sets neither.
 */
export function configurePlatform(env = process.env, { fetch = null, log = console } = {}) {
  const name = String(env.SUBMISSION_PLATFORM ?? "").trim().toLowerCase();
  configured = null;
  if (name === "") return null;
  if (name !== "classroom50") {
    log.warn?.(`[exam] SUBMISSION_PLATFORM=${name} is not a platform this server knows; no submission platform.`);
    return null;
  }
  const token = String(env.CLASSROOM50_TOKEN ?? "").trim();
  if (token) secrets.add(token);
  const client = githubClient({
    token,
    baseUrl: String(env.CLASSROOM50_API_URL ?? "").trim() || "https://api.github.com",
    fetch,
    tokenName: "CLASSROOM50_TOKEN",
  });
  configured = classroom50({ client, log: { warn: (line) => log.warn?.(redact(line)) } });
  return configured;
}

/** Sets the platform directly, for the checks; `null` takes it away. */
export function setPlatform(adapter) {
  configured = adapter;
  return configured;
}

/** The instance's platform, or null. */
export function platform() {
  return configured;
}
