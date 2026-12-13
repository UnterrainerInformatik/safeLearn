/**
 * A fake GitHub for the submission platform's checks (`submission-platform`):
 * an in-process HTTP server answering the few REST endpoints the Classroom 50
 * adapter uses - a repository, the Contents API with blob `sha`s, a
 * repository's branches, and a team's access to a repository - and those of
 * the roster sync (`submission-roster`): the token's user, an org's teams with
 * members and descriptions, its e-mail invitations (pending, failed,
 * accepted), and the classroom's `roster.csv`; and those of the group teams
 * (`submission-groups`): adding a member to a team (`PUT .../memberships/:login`),
 * the team repository the first accepting member makes, and the classroom's
 * `teams.json` (an ordinary file of the Contents API). List endpoints page as
 * GitHub does (`per_page`, `page`). No network, no real token: `npm test` never
 * touches GitHub or Classroom 50.
 *
 * `startFakeGitHub({ token })` resolves to
 *
 *   { url, token, repos, files, grants, teams, invitations, failedInvitations, requests, hooks, accounts,
 *     addClassroom, assignments, roster, writeRoster, addTeam, accept, expire, teamsFile,
 *     teamMembers, groupTeams, acceptTeam, close }
 *
 * `accept(org, email, { id, login })` accepts the pending invitation of
 * `email` as that account: it joins the invitation's teams and the
 * invitation is gone. `expire(org, email)` moves it to the failed ones.
 *
 * `acceptTeam(org, teamSlug, repo)` is a member accepting a team assignment:
 * the repository is made and the team gets push on it.
 *
 * `hooks.beforePut(path)` runs before a write is applied (a check writes a
 * concurrent change there); `hooks.fail` set to a status answers every
 * request with it; `hooks.unreachable` drops every connection;
 * `hooks.membershipStatus` answers every membership change with that status.
 */

import { createHash } from "node:crypto";
import http from "node:http";

const sha = (text) => createHash("sha1").update(text).digest("hex");

export async function startFakeGitHub({ token = "fake-token-0123456789" } = {}) {
  const repos = new Map(); // "owner/repo" -> repo JSON
  const files = new Map(); // "owner/repo/path" -> { text, sha }
  const grants = new Map(); // "org/team" -> Set("owner/repo")
  const teams = new Map(); // "org" -> Map(slug -> { id, slug, name, privacy, description, created_at, members: [{ id, login }] })
  const invitations = new Map(); // "org" -> [{ id, email, login, created_at, team_ids }]
  const failedInvitations = new Map(); // "org" -> [{ id, email, failed_at }]
  const user = { login: "boterainer", id: 900001 };
  const accounts = new Map(); // lower-case login -> GitHub id, for the members a team gets by login
  let nextTeamId = 1;
  let nextInvitationId = 5000;
  const requests = [];
  const hooks = { beforePut: null, fail: null, unreachable: false, putStatus: null, patchPrivacy: null, invitationStatus: null, invitationMessage: null, membershipStatus: null };

  const server = http.createServer(async (req, res) => {
    if (hooks.unreachable) {
      req.socket.destroy();
      return;
    }
    let body = "";
    for await (const chunk of req) body += chunk;
    const url = new URL(req.url, "http://fake");
    requests.push({ method: req.method, path: url.pathname, authorization: req.headers.authorization ?? null });
    const send = (status, json, headers = {}) => {
      res.writeHead(status, { "Content-Type": "application/json", ...headers });
      res.end(json === undefined ? "" : JSON.stringify(json));
    };
    if (req.headers.authorization !== `Bearer ${token}`) return send(401, { message: "Bad credentials" });
    if (hooks.fail) return send(hooks.fail, { message: `failing with ${hooks.fail}` }, hooks.fail === 429 ? { "retry-after": "30" } : {});
    const parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);

    // GET /repos/:owner/:repo
    if (parts[0] === "repos" && parts.length === 3 && req.method === "GET") {
      const repo = repos.get(`${parts[1]}/${parts[2]}`);
      return repo ? send(200, repo) : send(404, { message: "Not Found" });
    }
    // GET /repos/:owner/:repo/branches
    if (parts[0] === "repos" && parts[3] === "branches" && req.method === "GET") {
      const repo = repos.get(`${parts[1]}/${parts[2]}`);
      if (!repo) return send(404, { message: "Not Found" });
      return send(200, repo.size > 0 || repo.hasCommits ? [{ name: repo.default_branch }] : []);
    }
    // /repos/:owner/:repo/contents/:path
    if (parts[0] === "repos" && parts[3] === "contents") {
      const key = `${parts[1]}/${parts[2]}/${parts.slice(4).join("/")}`;
      if (req.method === "GET") {
        const file = files.get(key);
        if (!file) return send(404, { message: "Not Found" });
        return send(200, { type: "file", encoding: "base64", content: Buffer.from(file.text).toString("base64"), sha: file.sha });
      }
      if (req.method === "PUT") {
        if (hooks.beforePut) await hooks.beforePut(key);
        if (hooks.putStatus) return send(hooks.putStatus, { message: "refused" });
        const input = JSON.parse(body);
        const current = files.get(key);
        if (current && current.sha !== input.sha) return send(409, { message: `${key} does not match ${input.sha}` });
        const text = Buffer.from(input.content, "base64").toString("utf8");
        files.set(key, { text, sha: sha(text), message: input.message });
        return send(200, { content: { sha: sha(text) } });
      }
    }
    const page = (items) => {
      const size = Number(url.searchParams.get("per_page") ?? 30);
      const number = Number(url.searchParams.get("page") ?? 1);
      return items.slice((number - 1) * size, number * size);
    };
    // GET /user
    if (parts[0] === "user" && parts.length === 1 && req.method === "GET") return send(200, user);
    // /orgs/:org/teams, /orgs/:org/teams/:team, .../members, .../memberships/:login
    if (parts[0] === "orgs" && parts[2] === "teams" && parts[4] !== "repos") {
      const orgTeams = teamsOf(parts[1]);
      if (parts.length === 3 && req.method === "GET") return send(200, page([...orgTeams.values()].map(teamJson)));
      if (parts.length === 3 && req.method === "POST") {
        const input = JSON.parse(body || "{}");
        const slug = String(input.name).toLowerCase();
        if (orgTeams.has(slug)) return send(422, { message: "Validation Failed", errors: [{ code: "already_exists", field: "name" }] });
        const team = addTeam(parts[1], slug, { description: input.description ?? "", privacy: input.privacy ?? "closed", members: [{ ...user, id: String(user.id) }] });
        return send(201, teamJson(team));
      }
      const team = orgTeams.get(parts[3]);
      if (!team) return send(404, { message: "Not Found" });
      if (parts.length === 4 && req.method === "GET") return send(200, teamJson(team));
      if (parts.length === 4 && req.method === "PATCH") {
        const input = JSON.parse(body || "{}");
        if (hooks.patchPrivacy) input.privacy = hooks.patchPrivacy;
        if (input.privacy !== undefined) team.privacy = input.privacy;
        if (input.description !== undefined) team.description = input.description;
        return send(200, teamJson(team));
      }
      if (parts.length === 4 && req.method === "DELETE") {
        orgTeams.delete(team.slug);
        return send(204);
      }
      if (parts[4] === "members" && req.method === "GET") return send(200, page(team.members.map((member) => ({ login: member.login, id: Number(member.id) }))));
      if (parts[4] === "memberships" && req.method === "PUT") {
        if (hooks.membershipStatus) return send(hooks.membershipStatus, { message: "refused" });
        const login = String(parts[5]);
        const input = JSON.parse(body || "{}");
        if (!team.members.some((member) => member.login.toLowerCase() === login.toLowerCase())) {
          team.members.push({ id: String(accounts.get(login.toLowerCase()) ?? 700000 + accounts.size), login });
        }
        return send(200, { url: "", role: input.role ?? "member", state: "active" });
      }
      if (parts[4] === "memberships" && req.method === "DELETE") {
        if (hooks.membershipStatus) return send(hooks.membershipStatus, { message: "refused" });
        const before = team.members.length;
        team.members = team.members.filter((member) => member.login.toLowerCase() !== String(parts[5]).toLowerCase());
        return before === team.members.length ? send(404, { message: "Not Found" }) : send(204);
      }
    }
    // /orgs/:org/invitations, /orgs/:org/invitations/:id, /orgs/:org/failed_invitations
    if (parts[0] === "orgs" && parts[2] === "invitations") {
      const live = invitationsOf(parts[1]);
      if (parts.length === 3 && req.method === "GET") return send(200, page(live.map(({ team_ids, ...rest }) => rest)));
      if (parts.length === 3 && req.method === "POST") {
        const input = JSON.parse(body || "{}");
        if (hooks.invitationStatus) return send(hooks.invitationStatus, { message: hooks.invitationMessage ?? "refused" });
        const email = String(input.email ?? "").toLowerCase();
        if (live.some((invitation) => invitation.email === email)) return send(422, { message: "Validation Failed", errors: [{ message: "Invitee is already a part of this organization or has a pending invitation" }] });
        const invitation = { id: nextInvitationId++, email, login: null, role: input.role, created_at: new Date().toISOString(), team_ids: input.team_ids ?? [] };
        live.push(invitation);
        const { team_ids, ...rest } = invitation;
        return send(201, rest);
      }
      if (parts.length === 4 && req.method === "DELETE") {
        const id = Number(parts[3]);
        const failed = failedOf(parts[1]);
        const index = live.findIndex((invitation) => invitation.id === id);
        const failedIndex = failed.findIndex((invitation) => invitation.id === id);
        if (index >= 0) live.splice(index, 1);
        else if (failedIndex >= 0) failed.splice(failedIndex, 1);
        else return send(404, { message: "Not Found" });
        return send(204);
      }
    }
    if (parts[0] === "orgs" && parts[2] === "failed_invitations" && req.method === "GET") return send(200, page(failedOf(parts[1])));
    // /orgs/:org/teams/:team/repos/:owner/:repo
    if (parts[0] === "orgs" && parts[2] === "teams" && parts[4] === "repos") {
      const team = `${parts[1]}/${parts[3]}`;
      const repo = `${parts[5]}/${parts[6]}`;
      if (req.method === "GET") return grants.get(team)?.has(repo) ? send(204) : send(404, { message: "Not Found" });
      if (req.method === "PUT") {
        if (!grants.has(team)) grants.set(team, new Set());
        grants.get(team).add(repo);
        return send(204);
      }
    }
    send(404, { message: "Not Found" });
  });
  server.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const url = `http://127.0.0.1:${server.address().port}`;

  function teamsOf(org) {
    if (!teams.has(org)) teams.set(org, new Map());
    return teams.get(org);
  }
  function invitationsOf(org) {
    if (!invitations.has(org)) invitations.set(org, []);
    return invitations.get(org);
  }
  function failedOf(org) {
    if (!failedInvitations.has(org)) failedInvitations.set(org, []);
    return failedInvitations.get(org);
  }
  function teamJson(team) {
    return { id: team.id, slug: team.slug, name: team.name, privacy: team.privacy, description: team.description, created_at: team.created_at };
  }

  /** Adds a team to the org: `{ description, privacy, members: [{ id, login }] }`. */
  function addTeam(org, slug, { description = "", privacy = "closed", members = [], id = nextTeamId++ } = {}) {
    const team = { id, slug, name: slug, privacy, description, created_at: new Date().toISOString(), members: members.map((member) => ({ id: String(member.id), login: member.login })) };
    teamsOf(org).set(slug, team);
    return team;
  }

  /** Accepts the pending invitation of `email` as `{ id, login }`: the account joins its teams, the invitation is gone. */
  function accept(org, email, account) {
    const live = invitationsOf(org);
    const index = live.findIndex((invitation) => invitation.email === email.toLowerCase());
    if (index < 0) throw new Error(`no pending invitation for ${email}`);
    const [invitation] = live.splice(index, 1);
    for (const team of teamsOf(org).values()) {
      if (invitation.team_ids.includes(team.id)) team.members.push({ id: String(account.id), login: account.login });
    }
  }

  /** Lets the pending invitation of `email` expire: it moves to the failed ones. */
  function expire(org, email) {
    const live = invitationsOf(org);
    const index = live.findIndex((invitation) => invitation.email === email.toLowerCase());
    if (index < 0) throw new Error(`no pending invitation for ${email}`);
    const [invitation] = live.splice(index, 1);
    failedOf(org).push({ id: invitation.id, email: invitation.email, failed_at: new Date().toISOString() });
  }

  /** Adds the org's `classroom50` repo (once) and a classroom with `assignments` and `roster` (the text of `roster.csv`, header only by default). */
  function addClassroom(org, classroom, { assignments = [], active = undefined, secret = undefined, schema = "classroom50/assignments/v1", name = classroom.toUpperCase(), roster = "username,first_name,last_name,email,section,github_id,role\n", members = [] } = {}) {
    if (!repos.has(`${org}/classroom50`)) repos.set(`${org}/classroom50`, { name: "classroom50", private: true, default_branch: "main", size: 10 });
    const meta = {
      schema: "classroom50/classroom/v1",
      name,
      short_name: classroom,
      term: "",
      org,
      ...(secret === undefined ? {} : { secret }),
      ...(active === undefined ? {} : { active }),
      team: { id: addTeam(org, `classroom50-${classroom}`, { members }).id, slug: `classroom50-${classroom}` },
      teams: Object.fromEntries(["teacher", "hta", "ta"].map((role) => [role, { id: addTeam(org, `classroom50-${classroom}-${role}`).id, slug: `classroom50-${classroom}-${role}` }])),
    };
    const put = (path, value) => {
      const text = `${JSON.stringify(value, null, 2)}\n`;
      files.set(`${org}/classroom50/${classroom}/${path}`, { text, sha: sha(text) });
    };
    put("classroom.json", meta);
    put("assignments.json", { schema, assignments });
    if (roster !== null) writeRoster(org, classroom, roster);
  }

  /** The classroom's `roster.csv` text, or null. */
  function roster(org, classroom) {
    return files.get(`${org}/classroom50/${classroom}/roster.csv`)?.text ?? null;
  }

  /** Replaces the classroom's `roster.csv` with `text`, as another client would. */
  function writeRoster(org, classroom, text) {
    files.set(`${org}/classroom50/${classroom}/roster.csv`, { text, sha: sha(text) });
  }

  /** The classroom's `assignments.json`, parsed. */
  function assignments(org, classroom) {
    const file = files.get(`${org}/classroom50/${classroom}/assignments.json`);
    return file ? JSON.parse(file.text) : null;
  }

  /** Replaces the classroom's `assignments.json` with `value`, as another client would. */
  function writeAssignments(org, classroom, value) {
    const text = `${JSON.stringify(value, null, 2)}\n`;
    files.set(`${org}/classroom50/${classroom}/assignments.json`, { text, sha: sha(text) });
  }

  /** The classroom's `teams.json`: its text and the file parsed, or null. */
  function teamsFile(org, classroom) {
    const file = files.get(`${org}/classroom50/${classroom}/teams.json`);
    return file ? { text: file.text, json: JSON.parse(file.text), message: file.message } : null;
  }

  /** The logins on the team `slug`, sorted, lower case; null when there is no such team. */
  function teamMembers(org, slug) {
    const team = teamsOf(org).get(slug);
    return team ? team.members.map((member) => member.login.toLowerCase()).sort() : null;
  }

  /** The org's group teams (`classroom50-group-*`) with their description and members. */
  function groupTeams(org) {
    return [...teamsOf(org).values()].filter((team) => team.slug.startsWith("classroom50-group-"));
  }

  /** A member accepts the team assignment: the repository `repo` is made in the org and the team gets push on it. */
  function acceptTeam(org, slug, repo) {
    if (!teamsOf(org).has(slug)) throw new Error(`no team ${slug}`);
    repos.set(`${org}/${repo}`, { name: repo, private: true, default_branch: "main", size: 1, commits: [] });
    const key = `${org}/${slug}`;
    if (!grants.has(key)) grants.set(key, new Set());
    grants.get(key).add(`${org}/${repo}`);
    return repos.get(`${org}/${repo}`);
  }

  // Kept-alive connections of another process (the instance under test) would hold close() open.
  const close = () =>
    new Promise((resolve) => {
      server.close(resolve);
      server.closeAllConnections();
    });
  return {
    url,
    token,
    repos,
    files,
    grants,
    teams,
    invitations,
    failedInvitations,
    user,
    accounts,
    requests,
    hooks,
    addClassroom,
    assignments,
    writeAssignments,
    roster,
    writeRoster,
    addTeam,
    accept,
    expire,
    teamsFile,
    teamMembers,
    groupTeams,
    acceptTeam,
    close,
  };
}

/** Starts the fake as a process of its own when run directly: prints its URL, for a test server to point at. */
if (import.meta.url === `file://${process.argv[1]}`) {
  const fake = await startFakeGitHub({ token: process.env.FAKE_GITHUB_TOKEN });
  console.log(fake.url);
}
