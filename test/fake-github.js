/**
 * A fake GitHub for the submission platform's checks (`submission-platform`):
 * an in-process HTTP server answering the few REST endpoints the Classroom 50
 * adapter uses - a repository, the Contents API with blob `sha`s, a
 * repository's branches, and a team's access to a repository. No network,
 * no real token: `npm test` never touches GitHub or Classroom 50.
 *
 * `startFakeGitHub({ token })` resolves to
 *
 *   { url, token, repos, files, grants, requests, hooks, addClassroom, assignments, close }
 *
 * `hooks.beforePut(path)` runs before a write is applied (a check writes a
 * concurrent change there); `hooks.fail` set to a status answers every
 * request with it; `hooks.unreachable` drops every connection.
 */

import { createHash } from "node:crypto";
import http from "node:http";

const sha = (text) => createHash("sha1").update(text).digest("hex");

export async function startFakeGitHub({ token = "fake-token-0123456789" } = {}) {
  const repos = new Map(); // "owner/repo" -> repo JSON
  const files = new Map(); // "owner/repo/path" -> { text, sha }
  const grants = new Map(); // "org/team" -> Set("owner/repo")
  const requests = [];
  const hooks = { beforePut: null, fail: null, unreachable: false, putStatus: null };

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

  /** Adds the org's `classroom50` repo (once) and a classroom with `assignments`. */
  function addClassroom(org, classroom, { assignments = [], active = undefined, secret = undefined, schema = "classroom50/assignments/v1", name = classroom.toUpperCase() } = {}) {
    if (!repos.has(`${org}/classroom50`)) repos.set(`${org}/classroom50`, { name: "classroom50", private: true, default_branch: "main", size: 10 });
    const meta = {
      schema: "classroom50/classroom/v1",
      name,
      short_name: classroom,
      term: "",
      org,
      ...(secret === undefined ? {} : { secret }),
      ...(active === undefined ? {} : { active }),
      team: { id: 1, slug: `classroom50-${classroom}` },
      teams: { teacher: { id: 2, slug: `classroom50-${classroom}-teacher` }, hta: { id: 3, slug: `classroom50-${classroom}-hta` }, ta: { id: 4, slug: `classroom50-${classroom}-ta` } },
    };
    const put = (path, value) => {
      const text = `${JSON.stringify(value, null, 2)}\n`;
      files.set(`${org}/classroom50/${classroom}/${path}`, { text, sha: sha(text) });
    };
    put("classroom.json", meta);
    put("assignments.json", { schema, assignments });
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

  // Kept-alive connections of another process (the instance under test) would hold close() open.
  const close = () =>
    new Promise((resolve) => {
      server.close(resolve);
      server.closeAllConnections();
    });
  return { url, token, repos, files, grants, requests, hooks, addClassroom, assignments, writeAssignments, close };
}

/** Starts the fake as a process of its own when run directly: prints its URL, for a test server to point at. */
if (import.meta.url === `file://${process.argv[1]}`) {
  const fake = await startFakeGitHub({ token: process.env.FAKE_GITHUB_TOKEN });
  console.log(fake.url);
}
