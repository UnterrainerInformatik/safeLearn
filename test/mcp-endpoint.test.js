/**
 * The MCP endpoint (`mcp-endpoint`), unit by unit: the switch and its
 * refusals, the protected resource metadata, the bearer gate with its
 * introspection cache and audience check, the roles of a verified token, the
 * teachers-only refusal, the protocol itself (initialize, tools/list, prompts)
 * and the `/ai` page.
 *
 * No browser, no Keycloak: the endpoint is mounted on an Express app of the
 * check's own, and introspection is a function of the check's own returning
 * claims shaped as Keycloak's introspection returns them. The same endpoint on
 * a running instance - the redirect for a browser, the pointer for a plain
 * fetch - is `test/mcp-instance.test.js`.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";

import express from "express";
import { auth } from "@modelcontextprotocol/sdk/client/auth.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

import { resolveMcpConfig } from "../middlewares/mcp/config.js";
import { claudeCommand, rootAnswer, rootPointer, rootPointerHtml } from "../middlewares/mcp/ai-page.js";
import { createMcpEndpoint, metadataUrlOf, teachersOnly } from "../middlewares/mcp/index.js";
import { registrationRoutes } from "../middlewares/mcp/registration.js";
import { openDatabase } from "../exam/db.js";
import { examTools } from "../exam/mcp-tools/index.js";
import { createTokenVerifier, maxCacheMs, mcpRequestFor, rolesOf } from "../middlewares/mcp/auth.js";
import { getPermissionContext } from "../permission-context.js";
import { deriveRoles } from "../middlewares/keycloak-middleware.js";
import { resolveCallerRoles } from "../middlewares/directory-service.js";

const clientId = "safelearn-mcp";
const issuer = "https://auth.example.test/realms/demo";

/** The realm's metadata, as Keycloak publishes it, cut to what matters here. */
const realm = {
  issuer,
  authorization_endpoint: `${issuer}/protocol/openid-connect/auth`,
  token_endpoint: `${issuer}/protocol/openid-connect/token`,
  revocation_endpoint: `${issuer}/protocol/openid-connect/revoke`,
  jwks_uri: `${issuer}/protocol/openid-connect/certs`,
  registration_endpoint: `${issuer}/clients-registrations/openid-connect`,
  response_types_supported: ["code"],
  subject_types_supported: ["public"],
  id_token_signing_alg_values_supported: ["RS256"],
  code_challenge_methods_supported: ["plain", "S256"],
  token_endpoint_auth_methods_supported: ["client_secret_basic", "client_secret_post"],
  authorization_response_iss_parameter_supported: true,
};

/** Claims as Keycloak's introspection answers them for an active token. */
function claims({ username = "tdent", name = "Teacher Dent", ldap = "CN=Teacher Dent,OU=Teachers,DC=example", aud = [clientId, "account"], exp = Math.floor(Date.now() / 1000) + 300, roles = [] } = {}) {
  return { active: true, aud, exp, preferred_username: username, name, ldap, resource_access: { safeLearn: { roles } } };
}

const tokens = {
  teacher: claims(),
  admin: claims({ username: "admin", name: "Ad Min", ldap: "", roles: ["admin"] }),
  student: claims({ username: "sdent", name: "Stu Dent", ldap: "CN=Stu Dent,OU=Students,DC=example" }),
  expired: claims({ exp: Math.floor(Date.now() / 1000) - 10 }),
  foreign: claims({ aud: ["safeLearn", "account"] }),
};

describe("the switch", () => {
  test("is off without MCP=on, and says nothing", () => {
    assert.deepEqual(resolveMcpConfig({}), { enabled: false, reason: null });
    assert.deepEqual(resolveMcpConfig({ MCP: "off", MCP_CLIENT_ID: "x", MCP_RESOURCE_URL: "https://a/mcp" }), { enabled: false, reason: null });
  });

  test("refuses AUTH=none and names it", () => {
    const resolved = resolveMcpConfig({ MCP: "on", MCP_CLIENT_ID: "x", MCP_RESOURCE_URL: "https://a/mcp" }, "none");
    assert.equal(resolved.enabled, false);
    assert.match(resolved.reason, /AUTH=none/);
  });

  test("names a missing client id", () => {
    const resolved = resolveMcpConfig({ MCP: "on", MCP_RESOURCE_URL: "https://a/mcp" });
    assert.equal(resolved.enabled, false);
    assert.match(resolved.reason, /MCP_CLIENT_ID/);
    assert.doesNotMatch(resolved.reason, /MCP_RESOURCE_URL/);
  });

  test("names a missing resource URL, and both when both are missing", () => {
    assert.match(resolveMcpConfig({ MCP: "on", MCP_CLIENT_ID: "x" }).reason, /MCP_RESOURCE_URL/);
    const both = resolveMcpConfig({ MCP: "on" }).reason;
    assert.match(both, /MCP_CLIENT_ID/);
    assert.match(both, /MCP_RESOURCE_URL/);
  });

  test("refuses a resource URL that is no URL", () => {
    assert.match(resolveMcpConfig({ MCP: "on", MCP_CLIENT_ID: "x", MCP_RESOURCE_URL: "htl.dev/mcp" }).reason, /not a URL/);
  });

  test("is on with every value, the skills folder defaulted", () => {
    const resolved = resolveMcpConfig({ MCP: "on", MCP_CLIENT_ID: "safelearn-mcp", MCP_RESOURCE_URL: "https://htl.dev/mcp/" });
    assert.equal(resolved.enabled, true);
    assert.equal(resolved.resourceUrl, "https://htl.dev/mcp");
    assert.equal(resolved.skillsDir, "/app/skills-instance");
  });
});

describe("the realm import of the MCP client", () => {
  const imported = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "..", "keycloak", "safelearn-mcp-client.json"), "utf8"));
  const [client] = imported.clients;

  test("is the public PKCE client /ai names, with the callbacks of every documented client", () => {
    assert.equal(imported.clients.length, 1);
    assert.equal(client.clientId, "safelearn-mcp");
    assert.equal(client.publicClient, true);
    assert.equal(client.standardFlowEnabled, true);
    assert.equal(client.directAccessGrantsEnabled, false, "no password grant");
    assert.equal(client.implicitFlowEnabled, false);
    assert.equal(client.serviceAccountsEnabled, false);
    assert.equal(client.attributes["pkce.code.challenge.method"], "S256");
    assert.equal(client.attributes["exclude.issuer.from.auth.response"], "true", "the answer to a sign-in names no issuer, since the tool knows the instance as one");
    for (const uri of ["http://localhost:33418/*", "http://127.0.0.1:33418/*", "https://vscode.dev/redirect", "https://claude.ai/api/mcp/auth_callback", "https://claude.com/api/mcp/auth_callback", "https://callback.mistral.ai/v1/integrations_auth/oauth2_callback", "https://console.mistral.ai/connectors/debugger/oauth-callback", "https://chatgpt.com/connector_platform_oauth_redirect", "http://localhost:7777/*", "http://127.0.0.1:7777/*", "cursor://anysphere.cursor-mcp/oauth/callback", "http://localhost:8787/callback"]) {
      assert.ok(client.redirectUris.includes(uri), uri);
    }
    assert.doesNotMatch(JSON.stringify(imported), /"secret"/i, "a public client has no secret");
  });

  test("lasts a year without use, and issues tokens the endpoint accepts with the claims a browser token has", () => {
    assert.ok(client.defaultClientScopes.includes("offline_access"));
    assert.ok(client.defaultClientScopes.includes("roles"), "the client roles reach resource_access");
    assert.equal(client.fullScopeAllowed, true, "the safeLearn client's roles are in scope");
    assert.equal(client.attributes["client.offline.session.idle.timeout"], String(365 * 24 * 3600));
    const audience = client.protocolMappers.find((mapper) => mapper.protocolMapper === "oidc-audience-mapper");
    assert.equal(audience.config["included.client.audience"], "safelearn-mcp");
    assert.equal(audience.config["access.token.claim"], "true");
    assert.equal(audience.config["introspection.token.claim"], "true");
    const ldap = client.protocolMappers.find((mapper) => mapper.config?.["claim.name"] === "ldap");
    assert.equal(ldap.config["user.attribute"], "LDAP_ENTRY_DN");
    assert.equal(ldap.config["access.token.claim"], "true");
    assert.equal(ldap.config["introspection.token.claim"], "true");
  });
});

describe("the instance's start for an LLM tool", () => {
  test("redirects a browser's navigation and answers everything else with the guide", () => {
    assert.equal(rootAnswer({ secFetchMode: "navigate", accept: "text/html,application/xhtml+xml" }), "redirect");
    assert.equal(rootAnswer({ secFetchMode: "navigate", accept: "*/*" }), "redirect");
    // What LLM tools send: no fetch metadata, or a fetch's own mode, HTML among what they take.
    assert.equal(rootAnswer({ accept: "text/markdown, text/html, */*" }), "html");
    assert.equal(rootAnswer({ secFetchMode: "cors", accept: "text/html" }), "html");
    assert.equal(rootAnswer({ accept: "*/*" }), "markdown");
    assert.equal(rootAnswer({}), "markdown");
  });

  test("carries the whole guide, so one fetch of the address is enough, and sends a browser on into the login", () => {
    const guide = "# Connect\n\nclaude mcp add --transport http --scope user htl-dev https://htl.dev/mcp --callback-port 33418 <x>\n";
    const markdown = rootPointer({ resourceUrl: "https://htl.dev/mcp", guide });
    assert.ok(markdown.includes(guide));
    assert.ok(markdown.includes("https://htl.dev/ai"));
    const html = rootPointerHtml({ resourceUrl: "https://htl.dev/mcp", guide, command: claudeCommand({ resourceUrl: "https://htl.dev/mcp" }) });
    assert.ok(html.indexOf("<code>claude mcp add") < html.indexOf("<pre>"), "the command comes first, ahead of the guide");
    assert.match(html, /<meta http-equiv="refresh" content="0; url=\/test">/);
    assert.ok(html.includes("claude mcp add --transport http --scope user htl-dev https://htl.dev/mcp --callback-port 33418 &lt;x&gt;"), "the guide, escaped");
    assert.match(html, /href="\/ai"/);
  });
});

describe("the token verifier", () => {
  test("keeps an introspection by the token's hash, until the token expires but at most a minute", async () => {
    let clock = 1_000_000_000_000;
    let calls = 0;
    const exp = Math.floor(clock / 1000) + 600;
    const verifier = createTokenVerifier({
      clientId,
      now: () => clock,
      introspect: async () => {
        calls += 1;
        return claims({ exp });
      },
    });
    assert.ok(await verifier.verify("token-a"));
    assert.ok(await verifier.verify("token-a"));
    assert.equal(calls, 1, "the second call is answered from the cache");
    clock += maxCacheMs + 1;
    assert.ok(await verifier.verify("token-a"));
    assert.equal(calls, 2, "after a minute the token is introspected again");
  });

  test("never keeps a refusal", async () => {
    let calls = 0;
    const verifier = createTokenVerifier({ clientId, introspect: async () => ((calls += 1), null) });
    assert.equal(await verifier.verify("token-b"), null);
    assert.equal(await verifier.verify("token-b"), null);
    assert.equal(calls, 2);
  });

  test("refuses an expired token and one of another audience even when active", async () => {
    const verifier = createTokenVerifier({ clientId, introspect: async (token) => tokens[token] ?? null });
    assert.equal(await verifier.verify("expired"), null);
    assert.equal(await verifier.verify("foreign"), null);
    assert.ok(await verifier.verify("teacher"));
  });
});

describe("the roles of a verified token", () => {
  test("are the roles a browser session of the same person holds", async () => {
    const claimed = claims({ name: "Teacher Dent", ldap: "CN=Teacher Dent,OU=Teachers,OU=5BHIF,DC=example" });
    // A browser session as passport stores it: the id token's claims, the groups derived from them.
    const browser = { user: { name: claimed.name, preferred_username: claimed.preferred_username, accessTokenDecoded: claimed, rolesCalculated: JSON.stringify(deriveRoles(claimed.ldap)) } };
    const fromBrowser = (await getPermissionContext(browser)).full;
    const fromMcp = (await getPermissionContext(mcpRequestFor(claimed))).full;
    assert.deepEqual([...fromMcp.roles].sort(), [...fromBrowser.roles].sort());
    assert.equal(fromMcp.isTeacher, true);
    assert.ok(fromMcp.roles.has("5bhif"));
    assert.ok(fromMcp.roles.has("teacher dent"), "the display name, as on the web page");
  });

  test("take the client roles in, as the browser does", () => {
    const { roles, isAdmin } = rolesOf(claims({ ldap: "" }), ["Admin", "teachers"]);
    assert.equal(isAdmin, true);
    assert.ok(roles.has("teacher") && roles.has("teachers"));
    // The directory search's decision is the same rule.
    assert.deepEqual([...resolveCallerRoles("", ["Admin", "teachers"], { name: "Teacher Dent" }).roles].sort(), [...rolesOf(claims({ ldap: "" }), ["Admin", "teachers"]).roles].sort());
  });

  test("never hold the student view", async () => {
    const context = await getPermissionContext(mcpRequestFor(claims()));
    assert.equal(context.preferences.vt, 1);
  });
});

describe("a tool's registration", () => {
  const servers = [];

  /** The registration routes on a server of their own, named by the address they are reached at. */
  async function serve(realmMetadata = () => realm) {
    const app = express();
    const server = await new Promise((resolve) => {
      const listening = app.listen(0, "127.0.0.1", () => resolve(listening));
    });
    servers.push(server);
    const base = `http://127.0.0.1:${server.address().port}`;
    app.use(registrationRoutes({ instanceUrl: base, clientId, realmMetadata }));
    return base;
  }

  after(() => servers.forEach((server) => server.close()));

  const register = (base, body, type = "application/json") =>
    fetch(`${base}/mcp-oauth/register`, { method: "POST", headers: { "Content-Type": type }, body: typeof body === "string" ? body : JSON.stringify(body) });

  test("is found through the realm's metadata, published by the instance at both addresses", async () => {
    const base = await serve();
    for (const where of ["/.well-known/oauth-authorization-server", "/.well-known/openid-configuration"]) {
      const response = await fetch(`${base}${where}`);
      assert.equal(response.status, 200, where);
      const { authorization_response_iss_parameter_supported: _announced, ...rest } = realm;
      assert.deepEqual(await response.json(), { ...rest, issuer: base, registration_endpoint: `${base}/mcp-oauth/register`, token_endpoint_auth_methods_supported: ["none"] });
    }
  });

  test("is answered with 503 until the realm can be read, then read once", async () => {
    let reads = 0;
    const answers = [
      () => undefined,
      () => {
        throw new Error("not discovered");
      },
      () => realm,
    ];
    const base = await serve(() => answers[reads++]());
    const statuses = [];
    for (let i = 0; i < 4; i += 1) statuses.push((await fetch(`${base}/.well-known/oauth-authorization-server`)).status);
    assert.deepEqual(statuses, [503, 503, 200, 200]);
    assert.equal(reads, 3, "the realm's metadata is kept once it was read");
  });

  test("hands every tool the same public client, its callbacks and no secret", async () => {
    const base = await serve();
    for (const redirect_uris of [["https://claude.ai/api/mcp/auth_callback"], ["http://localhost:33418/callback", "https://elsewhere.test/cb"]]) {
      const response = await register(base, { client_name: "A tool", redirect_uris, token_endpoint_auth_method: "client_secret_post" });
      assert.equal(response.status, 201);
      assert.equal(response.headers.get("cache-control"), "no-store");
      assert.deepEqual(await response.json(), { client_id: clientId, token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], redirect_uris });
    }
  });

  test("is refused with 400 when its form is wrong", async () => {
    const base = await serve();
    const good = { redirect_uris: ["https://claude.ai/api/mcp/auth_callback"] };
    const cases = [
      ["no JSON", "{redirect_uris", "invalid_client_metadata"],
      ["a list", [], "invalid_client_metadata"],
      ["another content type", JSON.stringify(good), "invalid_client_metadata", "text/plain"],
      ["too large", { ...good, client_name: "x".repeat(17 * 1024) }, "invalid_client_metadata"],
      ["no callback", {}, "invalid_redirect_uri"],
      ["an empty list", { redirect_uris: [] }, "invalid_redirect_uri"],
      ["a callback that is no string", { redirect_uris: ["https://a.test/cb", 7] }, "invalid_redirect_uri"],
    ];
    for (const [what, body, error, type] of cases) {
      const response = await register(base, body, type);
      assert.equal(response.status, 400, what);
      assert.equal((await response.json()).error, error, what);
    }
  });

  test("leads the MCP SDK's own client to the realm's sign-in with the URL alone", async () => {
    const base = await serve();
    const redirectUrl = "http://localhost:33418/callback";
    let saved = null;
    let opened = null;
    const provider = {
      redirectUrl,
      clientMetadata: { client_name: "A tool", redirect_uris: [redirectUrl] },
      clientInformation: () => saved ?? undefined,
      saveClientInformation: (information) => (saved = information),
      tokens: () => undefined,
      saveTokens: () => {},
      saveCodeVerifier: () => {},
      codeVerifier: () => "",
      redirectToAuthorization: (url) => (opened = url),
    };
    assert.equal(await auth(provider, { serverUrl: base }), "REDIRECT");
    assert.equal(saved.client_id, clientId);
    assert.equal(opened.origin + opened.pathname, realm.authorization_endpoint);
    assert.equal(opened.searchParams.get("client_id"), clientId);
    assert.equal(opened.searchParams.get("code_challenge_method"), "S256");
  });
});

describe("the endpoint", () => {
  let server;
  let base;
  let skillsDir;
  let examDir;
  let db;
  let introspected = 0;

  before(async () => {
    skillsDir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-mcp-skills-"));
    examDir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-mcp-exam-"));
    ({ db } = openDatabase(path.join(examDir, "exam.sqlite")));
    const app = express();
    const endpoint = createMcpEndpoint({
      config: { enabled: true, clientId, resourceUrl: "http://127.0.0.1/mcp", skillsDir },
      introspect: async (token) => {
        introspected += 1;
        return tokens[token] ?? null;
      },
      clientRolesOf: (claimed) => claimed.resource_access?.safeLearn?.roles ?? null,
      issuer: () => issuer,
      realmMetadata: () => realm,
    });
    app.use(endpoint.router);
    // The exam module's tools, as app.js attaches them once the module runs.
    endpoint.attach({ tools: examTools(db) });
    // What a session-gated instance answers for a path the endpoint does not serve.
    app.use((req, res) => res.status(404).end());
    await new Promise((resolve) => {
      server = app.listen(0, "127.0.0.1", resolve);
    });
    base = `http://127.0.0.1:${server.address().port}`;
  });

  after(() => {
    server?.close();
    db?.close();
    fs.rmSync(skillsDir, { recursive: true, force: true });
    fs.rmSync(examDir, { recursive: true, force: true });
  });

  /** A connected MCP client signed in with `token`. */
  async function connect(token) {
    const client = new Client({ name: "safelearn-check", version: "1.0.0" });
    const transport = new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { requestInit: { headers: { Authorization: `Bearer ${token}` } } });
    await client.connect(transport);
    return client;
  }

  const post = (headers = {}) =>
    fetch(`${base}/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", ...headers },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "x", version: "1" } } }),
    });

  test("serves the protected resource metadata at both paths, naming the resource and the instance as authorization server", async () => {
    for (const where of ["/.well-known/oauth-protected-resource", "/.well-known/oauth-protected-resource/mcp"]) {
      const response = await fetch(`${base}${where}`);
      assert.equal(response.status, 200, where);
      const document = await response.json();
      assert.equal(document.resource, "http://127.0.0.1/mcp");
      assert.deepEqual(document.authorization_servers, ["http://127.0.0.1"]);
      assert.doesNotMatch(JSON.stringify(document), /secret/i);
    }
    assert.equal(metadataUrlOf("https://htl.dev/mcp"), "https://htl.dev/.well-known/oauth-protected-resource/mcp");
  });

  test("challenges a call without a token toward the metadata", async () => {
    const response = await post();
    assert.equal(response.status, 401);
    assert.equal(response.headers.get("www-authenticate"), 'Bearer resource_metadata="http://127.0.0.1/.well-known/oauth-protected-resource/mcp"');
  });

  test("challenges an expired token, a token of another audience and an unknown one alike", async () => {
    for (const token of ["expired", "foreign", "unknown"]) {
      const response = await post({ Authorization: `Bearer ${token}` });
      assert.equal(response.status, 401, token);
      assert.match(response.headers.get("www-authenticate"), /resource_metadata=/);
    }
  });

  test("challenges a session cookie without a bearer token", async () => {
    const response = await post({ Cookie: "connect.sid=s%3Aanything.signature" });
    assert.equal(response.status, 401);
  });

  test("refuses a student with 403 and the teachers-only message, before any tool is listed", async () => {
    const response = await post({ Authorization: "Bearer student" });
    assert.equal(response.status, 403);
    assert.equal((await response.json()).error.message, teachersOnly);
  });

  test("lets a teacher initialize and list the tools, with instructions naming the corpus rule and the skill check", async () => {
    const client = await connect("teacher");
    try {
      const instructions = client.getInstructions();
      assert.match(instructions, /never written by the server/);
      assert.match(instructions, /list_skills/);
      assert.match(instructions, /before you write teaching material or look for it[^\n]*call get_conventions/);
      const { tools } = await client.listTools();
      // Every tool marked destructive is named as one that cannot be undone, and no other.
      const undone = /These cannot be undone: ([^.]*)\./.exec(instructions)?.[1].split(", ") ?? [];
      const destructive = tools.filter((tool) => tool.annotations?.destructiveHint).map((tool) => tool.name);
      assert.deepEqual([...undone].sort(), [...destructive].sort());
      for (const name of ["end_sitting", "close_year", "delete_test", "delete_column"]) assert.ok(undone.includes(name), name);
      assert.ok(!undone.includes("set_results") && !undone.includes("get_test"));
      // What a course does not do on purpose (course-not-done): a tool that changes data, undone by calling it again, and told apart from "done earlier".
      assert.match(instructions, /Tools that change data in the instance: [^.]*\bset_done_earlier, set_not_done\b/);
      assert.ok(!undone.includes("set_not_done"));
      assert.match(instructions, /set_not_done says this course leaves it out on purpose/);
      // Legal competences (legal-competences L8): the tool changes data and destroys no tick, and competences are proposed before they are written.
      const changing = /Tools that change data in the instance: ([^.]*)\./.exec(instructions)?.[1].split(", ") ?? [];
      assert.ok(changing.includes("set_legal_competences") && !undone.includes("set_legal_competences"));
      assert.match(instructions, /propose finer competences for it and write them to the line with set_competences only after an owner of the line agreed; for one class alone, write them with `classId`, which plans that class for itself/);
      // Lines (curriculum-lines): the layers are said in one place, a line is called "line (German Vorlage)", and the tools are listed by what they do.
      assert.match(instructions, /The layers read: the regulation \(legal competences\); the school [^\n]*; a line \(German Vorlage\)[^\n]*; and a class, which follows a line/);
      assert.match(instructions, /cuts the class loose[^\n]*`cutLoose`/);
      assert.doesNotMatch(instructions, /set_class_competences|three layers/);
      const reading = /Tools that only read: ([^.]*)\./.exec(instructions)?.[1].split(", ") ?? [];
      assert.ok(reading.includes("list_lines"));
      for (const name of ["create_line", "update_line", "delete_line", "set_default_line", "rename_curriculum", "set_block_competences", "set_line_block", "set_class_line", "set_class_block", "set_competences"]) assert.ok(changing.includes(name), `${name} changes data`);
      for (const name of ["delete_line", "set_class_line", "set_competences"]) assert.ok(undone.includes(name), `${name} cannot be undone`);
      // A change of line with a day (line-takeover): the comparison only reads, the corrections change data, and taking a change back cannot be undone.
      assert.ok(reading.includes("compare_class_line"));
      // The floor (legal-competence-floor): the tool only reads, and the instructions say what it checks and what it does not.
      for (const name of ["start_regulation", "update_regulation", "delete_regulation"]) assert.ok(changing.includes(name) && !reading.includes(name), `${name} changes data`);
      assert.match(instructions, /These cannot be undone:[^\n]*delete_regulation/);
      assert.match(instructions, /Regulations: a curriculum can hold several regulations[^\n]*The year a class started in decides[^\n]*without `confirm` first[^\n]*a write names the one it means \(`regulationId`, `tableId`\)/);
      assert.ok(reading.includes("check_competence_floor") && !changing.includes("check_competence_floor"));
      assert.match(instructions, /The floor: in every line, each legal competence needs at least one competence[^\n]*check_competence_floor[^\n]*refuses nothing[^\n]*says nothing of what a class has held or assessed/);
      // The coverage forecast (coverage-forecast): the tool only reads, and the instructions say that a missing lesson plan is no warning.
      assert.ok(reading.includes("check_coverage_forecast") && !changing.includes("check_coverage_forecast"));
      assert.match(instructions, /The coverage forecast[^\n]*check_coverage_forecast[^\n]*`notTaught`[^\n]*do not tell it as a warning/);
      for (const name of ["move_class_line_change", "take_back_class_line_change"]) assert.ok(changing.includes(name), `${name} changes data`);
      assert.ok(undone.includes("take_back_class_line_change") && !undone.includes("move_class_line_change"));
      assert.match(instructions, /A class's line holds from a day[^\n]*compare_class_line first/);
      // Offered blocks (subject-blocks): the three tools change data, removing one and the way out of the standard cannot be undone, and the instructions say what `use` does.
      for (const name of ["create_block", "update_block", "delete_block"]) assert.ok(changing.includes(name), `${name} changes data`);
      for (const name of ["update_block", "delete_block"]) assert.ok(undone.includes(name), `${name} cannot be undone`);
      assert.ok(!undone.includes("create_block") && !undone.includes("set_line_block"));
      assert.match(instructions, /Offered blocks \(German Angebot\)[^\n]*`use: true`[^\n]*told as `missing`, not owed/);
      // Offers among the pages of a block (block-page-offers): both tools change data and can be undone by the opposite call, and the instructions say when an offer counts.
      for (const name of ["set_line_pages", "set_class_pages"]) assert.ok(changing.includes(name) && !undone.includes(name), `${name} changes data`);
      assert.match(instructions, /Offers among the pages of a block[^\n]*counts for a course only once the line its class follows takes it[^\n]*set_class_pages[^\n]*cuts the class loose/);
      for (const hint of [/check_results first/, /own grading scale/, /release_column, or release_test for an offline test\) shows its results/, /an admin's/, /Photos never travel in tool arguments/]) {
        assert.match(instructions, hint);
      }
      const names = tools.map((tool) => tool.name);
      for (const name of ["list_files", "read_file", "search_corpus", "get_conventions", "list_skills", "get_skill_bundle"]) assert.ok(names.includes(name), name);
    } finally {
      await client.close();
    }
  });

  // planning-names-and-tabs D5: the tools carry the names a reader sees, without aliases.
  test("names the planning tools after the lesson plan and the lesson log, and refuses an older client's call by its schema", async () => {
    const client = await connect("teacher");
    try {
      const names = (await client.listTools()).tools.map((tool) => tool.name);
      for (const name of ["list_lesson_plans", "get_lesson_plan", "set_lesson_plan", "get_lesson_log", "set_lesson_log", "shift_lesson_log"]) assert.ok(names.includes(name), name);
      for (const gone of ["get_forecast", "set_forecast", "shift_lesson_plan"]) assert.ok(!names.includes(gone), `${gone} is no longer listed`);
      const instructions = client.getInstructions();
      assert.match(instructions, /whose name the manifest no longer lists[^\n]*offer to delete it, do not delete it unasked/);
      // The coverage forecast (coverage-forecast) is none of the planning records: its name and its tool are all that may say so.
      const records = instructions.replaceAll("check_coverage_forecast", "").replace("The coverage forecast (German Prognose)", "").replaceAll("`noForecast`", "");
      assert.doesNotMatch(records, /forecast|Prognose|Stundentabelle|showLessonPlan/i);
      assert.match(instructions, /list_lesson_plans/);
      assert.match(instructions, /update_course with lessonPlanId/);
      const stored = () => ["plan_entry", "forecast_lesson", "forecast_entry"].map((table) => db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n);
      const before = stored();
      // What a client that still knows the old names sends: a course and its lessons.
      const answer = await client.callTool({ name: "set_lesson_plan", arguments: { courseId: 1, lessons: [{ date: "2026-12-21", period: 1, entries: [{ text: "A" }] }] } });
      assert.equal(answer.isError, true);
      assert.match(JSON.stringify(answer.content), /firstSemester/);
      // The same with both semesters (several-lesson-plans D6): neither a lesson plan nor a curriculum named.
      const named = await client.callTool({ name: "set_lesson_plan", arguments: { courseId: 1, firstSemester: [{ entries: [{ text: "A" }] }], secondSemester: [] } });
      assert.equal(named.isError, true);
      assert.match(JSON.stringify(named.content), /lesson plan to overwrite or a curriculum/);
      assert.deepEqual(stored(), before, "nothing changed");
    } finally {
      await client.close();
    }
  });

  test("lets an admin in", async () => {
    const client = await connect("admin");
    await client.listTools();
    await client.close();
  });

  test("answers anything but POST with 405 once the token is valid", async () => {
    const response = await fetch(`${base}/mcp`, { headers: { Authorization: "Bearer teacher", Accept: "text/event-stream" } });
    assert.equal(response.status, 405);
  });

  test("offers the skills as prompts, and an extension edited in its folder on the next listing", async () => {
    const dir = path.join(skillsDir, "check-da-aba");
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "SKILL.md"), "---\nname: check-da-aba\ndescription: First version.\n---\n\n# First\n");
    const client = await connect("teacher");
    try {
      let { prompts } = await client.listPrompts();
      assert.equal(prompts.find((prompt) => prompt.name === "check-da-aba")?.description, "First version.");
      assert.ok(prompts.some((prompt) => prompt.name === "generate-presentation"), "the core skills are offered too");
      fs.writeFileSync(path.join(dir, "SKILL.md"), "---\nname: check-da-aba\ndescription: Second version.\n---\n\n# Second\n");
      ({ prompts } = await client.listPrompts());
      assert.equal(prompts.find((prompt) => prompt.name === "check-da-aba")?.description, "Second version.");
      const prompt = await client.getPrompt({ name: "check-da-aba" });
      assert.match(prompt.messages[0].content.text, /# Second/);
      const { resources } = await client.listResources();
      assert.ok(resources.some((resource) => resource.uri === "skill://instance/check-da-aba/SKILL.md"));
      const read = await client.readResource({ uri: "skill://core/generate-presentation/SKILL.md" });
      assert.match(read.contents[0].text, /name: generate-presentation/);
    } finally {
      await client.close();
    }
  });

  test("hands out the manifest and a bundle carrying its origin", async () => {
    const client = await connect("teacher");
    try {
      const manifest = JSON.parse((await client.callTool({ name: "list_skills", arguments: {} })).content[0].text);
      const core = manifest.skills.find((skill) => skill.name === "generate-presentation");
      assert.equal(core.set, "core");
      assert.match(core.version, /^[0-9a-f]{64}$/);
      const bundle = JSON.parse((await client.callTool({ name: "get_skill_bundle", arguments: { name: "generate-presentation" } })).content[0].text);
      const origin = JSON.parse(bundle.files.find((file) => file.path === ".safelearn-skill.json").content);
      assert.deepEqual(origin, { instance: "http://127.0.0.1", name: "generate-presentation", set: "core", version: core.version });
      assert.ok(bundle.files.some((file) => file.path === "SKILL.md" && file.encoding === "utf8"));
      assert.ok(bundle.files.some((file) => file.encoding === "base64"), "a picture travels as base64");
      const missing = await client.callTool({ name: "get_skill_bundle", arguments: { name: "no-such-skill" } });
      assert.equal(missing.isError, true);
    } finally {
      await client.close();
    }
  });

  test("answers the instance's conventions as they are now, or plainly that there are none", async () => {
    const file = path.join(skillsDir, "CONVENTIONS.md");
    const client = await connect("teacher");
    const ask = async () => {
      const result = await client.callTool({ name: "get_conventions", arguments: {} });
      assert.ok(!result.isError);
      return JSON.parse(result.content[0].text);
    };
    try {
      const none = await ask();
      assert.equal(none.conventions, null);
      assert.match(none.note, /states no conventions[^]*default folders and file names/);
      fs.writeFileSync(file, "# Conventions\n\nFirst.\n");
      assert.deepEqual(await ask(), { instance: "http://127.0.0.1", conventions: "# Conventions\n\nFirst." });
      fs.writeFileSync(file, "# Conventions\n\nSecond.\n");
      assert.match((await ask()).conventions, /Second/);
      const { prompts } = await client.listPrompts();
      const { resources } = await client.listResources();
      assert.ok(!JSON.stringify([prompts.map((prompt) => prompt.name), resources.map((resource) => resource.uri)]).includes("CONVENTIONS"), "never a skill");
    } finally {
      fs.rmSync(file, { force: true });
      await client.close();
    }
  });

  test("introspects a token once while it is cached", async () => {
    const before = introspected;
    await post({ Authorization: "Bearer teacher" });
    await post({ Authorization: "Bearer teacher" });
    assert.equal(introspected, before, "the teacher's token was verified by an earlier check and is still cached");
  });

  test("serves /ai as Markdown with everything a client needs, and no secret", async () => {
    const response = await fetch(`${base}/ai`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /text\/markdown/);
    const page = await response.text();
    assert.ok(page.includes("claude mcp add --transport http --scope user 127-0-0-1 http://127.0.0.1/mcp --callback-port 33418\n"), "the command, without a client id");
    assert.ok(page.includes("http://127.0.0.1/mcp --callback-port 33418 --client-id safelearn-mcp"), "the fallback names it");
    const app = page.slice(page.indexOf("## Claude app"), page.indexOf("## Mistral Le Chat"));
    assert.ok(app.indexOf("Connect") < app.indexOf("safelearn-mcp"), "the Claude app's steps need the URL only; the client id comes after them");
    assert.doesNotMatch(page, /registration: not offered|no\s+dynamic client registration/i);
    assert.ok(page.includes("Client id: safelearn-mcp"));
    assert.ok(page.includes(`${issuer}/account`), "names where access is removed");
    assert.match(page, /VS Code/);
    assert.match(page, /Claude app/);
    assert.match(page, /Mistral Le Chat/);
    for (const client of ["ChatGPT", "Gemini CLI", "Cursor"]) assert.match(page, new RegExp(`## ${client}`), client);
    assert.ok(page.includes("Client secret: none"));
    assert.doesNotMatch(page, /client_secret=|"secret"\s*:/i);
    assert.ok(page.indexOf("--callback-port 33418") < page.indexOf("## Server data"), "the full command comes first");
    assert.match(page, /doesn't accept sign-ins from Claude Code/, "the error a missing client id causes is named with its fix");
    for (const workflow of ["Ergebnisse eintragen", "Test zusammenstellen", "Schuljahr vorbereiten", "Fotos importieren"]) assert.ok(page.includes(workflow), workflow);
  });
});
