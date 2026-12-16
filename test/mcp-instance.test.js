/**
 * The MCP endpoint on a running instance (`mcp-endpoint`, `deployment-surface`):
 * the instance started from the working tree with `MCP=on` against the demo
 * realm, as the harness starts every instance.
 *
 * What only a running instance shows: an unauthenticated `GET /` still sends a
 * browser into the login and hands a plain fetch the pointer to `/ai`; the
 * open documents name the realm the instance really signs in against; a
 * browser session alone does not reach `/mcp`, and neither does a token of the
 * browser's own client, whose audience is not the MCP client's; and the core
 * skills, which lie in the application directory, are never rendered as a page.
 *
 * The endpoint's own logic - the gate, the tools, the skills - is unit-tested
 * in `test/mcp-endpoint.test.js`, `test/mcp-tools.test.js` and
 * `test/mcp-skills.test.js`.
 */

import assert from "node:assert/strict";
import http from "node:http";
import { afterEach, beforeEach, describe, test } from "node:test";

import { accessToken, applicationUrl, keepEvidenceOnFailure, sharedSession, shutdown } from "./harness.js";

// Read by the harness when it starts the instance: `instance.env` overrides
// only `EXAM_MODULE`, the rest of the environment is passed through.
process.env.MCP = "on";
process.env.MCP_CLIENT_ID = "safelearn-mcp";
process.env.MCP_RESOURCE_URL = `${applicationUrl}/mcp`;

keepEvidenceOnFailure(import.meta.filename, { beforeEach, afterEach });

/** An initialize request as an MCP client sends it, with `headers` added. */
function initialize(headers = {}) {
  return fetch(`${applicationUrl}/mcp`, {
    method: "POST",
    redirect: "manual",
    headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", ...headers },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "check", version: "1" } } }),
  });
}

/**
 * `GET path` with exactly `headers`, unfollowed. Not `fetch`: it replaces the
 * `Sec-Fetch-*` headers a browser's navigation carries with its own.
 */
function rawGet(pathname, headers) {
  return new Promise((resolve, reject) => {
    const request = http.get(new URL(pathname, applicationUrl), { headers }, (response) => {
      let body = "";
      response.setEncoding("utf8");
      response.on("data", (chunk) => (body += chunk));
      response.on("end", () => resolve({ status: response.statusCode, headers: response.headers, body }));
    });
    request.on("error", reject);
  });
}

describe("an instance with MCP switched on", () => {
  let teacher;

  test("starts, and a teacher signs in as before", async () => {
    teacher = await sharedSession("teacher");
    assert.ok(teacher);
  });

  test("sends a browser asking for its start into the login, naming /ai in a Link header", async () => {
    const response = await rawGet("/", { Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8", "Sec-Fetch-Mode": "navigate" });
    assert.equal(response.status, 302);
    assert.equal(new URL(response.headers.location, applicationUrl).pathname, "/test");
    assert.equal(response.headers.link, '</ai>; rel="help"');
  });

  test("hands a plain fetch of its start the whole connection guide as Markdown", async () => {
    const response = await fetch(`${applicationUrl}/`, { redirect: "manual", headers: { Accept: "*/*" } });
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /text\/markdown/);
    const text = await response.text();
    assert.ok(text.includes(`${new URL(applicationUrl).origin}/ai`));
    assert.ok(text.includes("--client-id safelearn-mcp --callback-port 33418"), "the guide itself, so one fetch is enough");
  });

  test("hands an LLM tool that also takes HTML the guide as a page, with a refresh into the login", async () => {
    const response = await rawGet("/", { Accept: "text/markdown, text/html, */*" });
    assert.equal(response.status, 200);
    assert.match(response.headers["content-type"], /text\/html/);
    assert.equal(response.headers.link, '</ai>; rel="help"');
    assert.ok(response.body.includes("--client-id safelearn-mcp --callback-port 33418"));
    assert.match(response.body, /http-equiv="refresh" content="0; url=\/test"/);
  });

  test("serves /ai and the metadata openly, naming the realm the instance signs in against", async () => {
    const page = await (await fetch(`${applicationUrl}/ai`)).text();
    assert.ok(page.includes("--client-id safelearn-mcp --callback-port 33418"));
    const metadata = await (await fetch(`${applicationUrl}/.well-known/oauth-protected-resource/mcp`)).json();
    assert.equal(metadata.resource, `${applicationUrl}/mcp`);
    assert.deepEqual(metadata.authorization_servers, [new URL(applicationUrl).origin]);
    const server = await (await fetch(`${applicationUrl}/.well-known/oauth-authorization-server`)).json();
    assert.equal(server.issuer, metadata.authorization_servers[0]);
    const [realm] = server.authorization_endpoint.split("/protocol/");
    assert.match(realm, /\/realms\//);
    assert.ok(server.token_endpoint.startsWith(`${realm}/`), "tokens come from the realm itself");
    assert.ok(page.includes(realm), "/ai names the same realm");
  });

  test("registers a tool without a session, with the client id and no secret", async () => {
    const { registration_endpoint: where } = await (await fetch(`${applicationUrl}/.well-known/oauth-authorization-server`)).json();
    const response = await fetch(where, { method: "POST", redirect: "manual", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ redirect_uris: ["http://localhost:33418/callback"] }) });
    assert.equal(response.status, 201);
    assert.equal(response.headers.get("set-cookie"), null, "no session is created");
    const client = await response.json();
    assert.equal(client.client_id, "safelearn-mcp");
    assert.equal("client_secret" in client, false);
  });

  test("challenges a call without a token", async () => {
    const response = await initialize();
    assert.equal(response.status, 401);
    assert.match(response.headers.get("www-authenticate"), /^Bearer resource_metadata="/);
  });

  test("does not let a browser session in, with or without the browser client's own token", async () => {
    const cookies = await teacher.page.cookies(applicationUrl);
    const cookie = cookies.map((entry) => `${entry.name}=${entry.value}`).join("; ");
    assert.equal((await initialize({ Cookie: cookie })).status, 401, "a session cookie authorizes nothing here");
    const token = await accessToken(teacher);
    assert.ok(token, "the teacher session holds an access token of the browser's client");
    assert.equal((await initialize({ Authorization: `Bearer ${token}` })).status, 401, "a token of another client of the realm is refused");
  });

  test("never renders a skill's Markdown, for a teacher either", async () => {
    // Asked from inside the teacher's page, so the session's cookie goes along.
    const answer = await teacher.page.evaluate(async (url) => {
      const response = await fetch(url, { credentials: "include" });
      return { url: response.url, text: await response.text() };
    }, `${applicationUrl}/skills/generate-test/SKILL.md`);
    assert.notEqual(new URL(answer.url).pathname, "/skills/generate-test/SKILL.md", "the request lands where an unserved path lands");
    assert.doesNotMatch(answer.text, /Generate a WMC Test|name: generate-test/);
  });

  test("ends", async () => {
    await shutdown();
  });
});
