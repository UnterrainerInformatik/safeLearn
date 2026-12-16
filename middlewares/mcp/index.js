/**
 * The MCP endpoint (`mcp-endpoint`): Streamable HTTP at `/mcp`, stateless -
 * a fresh server per request, no session held (design D1) - with its OAuth
 * discovery and the `/ai` page.
 *
 * Mounted ahead of the session middleware and of `checkAuthenticated`, like
 * the directory search: a call is identified by its bearer token alone, never
 * by a browser session, and no session is created for it. The router parses
 * its own JSON bodies, so the instance's general JSON limit stays as it is.
 *
 *   GET  /.well-known/oauth-protected-resource[/mcp]   open: the protected resource metadata (RFC 9728)
 *   GET  /.well-known/oauth-authorization-server         open, with POST /mcp-oauth/register: `registration.js`
 *   GET  /ai                                             open: setup for an LLM tool, Markdown
 *   POST /mcp                                            bearer token of the MCP client, teachers and admins only
 *
 * `createMcpEndpoint` answers the router and `attach`, which hands it the
 * exam module's tools once the module has started; until then, and on an
 * instance without the module, the endpoint offers the corpus and skill tools.
 */

import express from "express";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";

import { aiPage, instanceUrlOf, serverInstructions } from "./ai-page.js";
import { createTokenVerifier, mcpRequestFor, rolesOf } from "./auth.js";
import { corpusTools } from "./corpus-tools.js";
import { jsonResult, ToolRefusal, toolErrorResult } from "./errors.js";
import { registrationRoutes } from "./registration.js";
import { coreSkillsDir, createSkillSource, loadConventions, mimeTypeOf, skillBundle, skillFileText, skillManifest, skillResourceUri } from "./skills.js";

/** The protected resource metadata's address for the endpoint at `resourceUrl` (RFC 9728: inserted before the path). */
export function metadataUrlOf(resourceUrl) {
  const url = new URL(resourceUrl);
  return `${url.origin}/.well-known/oauth-protected-resource${url.pathname === "/" ? "" : url.pathname}`;
}

/** The message a verified caller who is no teacher is refused with. */
export const teachersOnly = "This MCP endpoint is for teachers. Your account signed in, but it does not act as a teacher here.";

const readOnly = Object.freeze({ readOnlyHint: true, destructiveHint: false, openWorldHint: false });

/** What `get_conventions` answers on an instance that states none. */
export const noConventions =
  "This instance states no conventions for teaching material. The default folders and file names in each skill apply.";

/** The skill tools: the instance's conventions, the manifest and the installable bundle. */
export function skillTools({ skillsOf, conventionsOf, instanceUrl }) {
  return [
    {
      name: "get_conventions",
      title: "Get the instance's conventions",
      description:
        "This instance's conventions for teaching material: where files lie, how they are named, which kinds there are " +
        "and how the question pool is laid out. Read them before you write or look for material; they win over the " +
        "folders and names a skill names as its defaults. `conventions` is null when the instance states none.",
      inputSchema: {},
      annotations: readOnly,
      handler: () => {
        const conventions = conventionsOf();
        return conventions === null ? { instance: instanceUrl, conventions, note: noConventions } : { instance: instanceUrl, conventions };
      },
    },
    {
      name: "list_skills",
      title: "List safeLearn skills",
      description:
        "The manifest of the skills this instance offers: name, set (`core` ships with safeLearn, `instance` is this " +
        "instance's own), description and content version. Compare it with your installed copies as the server instructions say.",
      inputSchema: {},
      annotations: readOnly,
      handler: () => ({ instance: instanceUrl, skills: skillManifest(skillsOf()) }),
    },
    {
      name: "get_skill_bundle",
      title: "Get a skill bundle",
      description:
        "All files of one skill, to write into ~/.claude/skills/<name>/: each with its path, its encoding (`utf8` or " +
        "`base64`) and its content, plus `.safelearn-skill.json` naming this instance and the version.",
      inputSchema: { name: z.string().describe("The skill's name, as list_skills names it.") },
      annotations: readOnly,
      handler: ({ name }) => {
        const skill = skillsOf().find((candidate) => candidate.name === name);
        if (!skill) throw new ToolRefusal(404, `There is no skill "${name}".`);
        return skillBundle(skill, instanceUrl);
      },
    },
  ];
}

/**
 * One MCP server for one call by the holder of `claims`: the tools of `tools`,
 * the skills of `skills` as prompts and resources, and the instructions.
 */
export function buildServer({ claims, tools, skills, resourceUrl }) {
  const readTools = tools.filter((tool) => tool.annotations?.readOnlyHint).map((tool) => tool.name);
  const writeTools = tools.filter((tool) => !tool.annotations?.readOnlyHint).map((tool) => tool.name);
  // Named from the tools' own annotations, so a new destructive tool is named without a list to keep (D10).
  const destructiveTools = tools.filter((tool) => tool.annotations?.destructiveHint).map((tool) => tool.name);
  const server = new McpServer(
    { name: "safelearn", title: `safeLearn ${instanceUrlOf(resourceUrl)}`, version: "1.0.0" },
    { instructions: serverInstructions({ resourceUrl, readTools, writeTools, destructiveTools }) }
  );
  // The instance's address, for a tool answering a URL of it (the photo upload).
  const context = { req: (views) => mcpRequestFor(claims, views), claims, instanceUrl: instanceUrlOf(resourceUrl) };

  for (const tool of tools) {
    server.registerTool(
      tool.name,
      { title: tool.title, description: tool.description, inputSchema: tool.inputSchema, annotations: tool.annotations },
      async (args) => {
        try {
          return jsonResult(await tool.handler(args ?? {}, context));
        } catch (error) {
          return toolErrorResult(error, tool.name);
        }
      }
    );
  }

  for (const skill of skills) {
    server.registerPrompt(skill.name, { title: skill.name, description: skill.description }, () => ({
      description: skill.description,
      messages: [{ role: "user", content: { type: "text", text: skillFileText(skill, "SKILL.md") ?? "" } }],
    }));
    for (const file of skill.files) {
      const uri = skillResourceUri(skill, file.path);
      const mimeType = mimeTypeOf(file.path);
      server.registerResource(`${skill.set}/${skill.name}/${file.path}`, uri, { mimeType, description: `${file.path} of the skill ${skill.name}` }, () => {
        const text = skillFileText(skill, file.path);
        return { contents: [text === null ? { uri, mimeType, blob: file.content.toString("base64") } : { uri, mimeType, text }] };
      });
    }
  }
  return server;
}

/** A JSON-RPC error body, as an MCP client reads a refusal before any session exists. */
function rpcError(message, code = -32001) {
  return { jsonrpc: "2.0", error: { code, message }, id: null };
}

/**
 * The endpoint for `config` (`resolveMcpConfig`). `introspect(token)` resolves
 * to an active token's claims or null; `clientRolesOf(claims)` reads the
 * application client's roles from them; `issuer()` answers the realm's issuer
 * URL once Keycloak is discovered, and `realmMetadata()` the realm's whole
 * metadata. The checks pass their own.
 */
export function createMcpEndpoint({ config, introspect, clientRolesOf, issuer, realmMetadata, coreDir = coreSkillsDir }) {
  const { clientId, resourceUrl, skillsDir } = config;
  const metadataUrl = metadataUrlOf(resourceUrl);
  const instanceUrl = instanceUrlOf(resourceUrl);
  const verifier = createTokenVerifier({ introspect, clientId });
  // Read again only when a file changed, so an edit shows on the next listing without a restart.
  const skillsOf = createSkillSource({ coreDir, instanceDir: skillsDir });
  let moduleTools = [];
  let unresolvedHandouts = null;

  const router = express.Router();

  const metadata = (req, res) => {
    res.set("Cache-Control", "no-store");
    res.json({
      resource: resourceUrl,
      // The instance itself: its metadata leads on to the realm and names where to register.
      authorization_servers: [instanceUrl],
      bearer_methods_supported: ["header"],
      scopes_supported: ["openid", "offline_access"],
      resource_name: `safeLearn ${instanceUrl}`,
      resource_documentation: `${instanceUrl}/ai`,
    });
  };
  router.get("/.well-known/oauth-protected-resource", metadata);
  router.get("/.well-known/oauth-protected-resource/mcp", metadata);
  router.use(registrationRoutes({ instanceUrl, clientId, realmMetadata }));

  router.get("/ai", (req, res) => {
    res.set({ "Content-Type": "text/markdown; charset=utf-8", "Cache-Control": "no-cache" });
    res.send(aiPage({ resourceUrl, clientId, issuer: issuer() }));
  });

  const challenge = (res) => {
    res
      .status(401)
      .set("WWW-Authenticate", `Bearer resource_metadata="${metadataUrl}"`)
      .json(rpcError("A valid bearer token of the MCP client is required. Sign in through your MCP client.", -32001));
  };

  /** The gate: a verified token of the MCP client, held by a teacher or an admin. */
  const gate = (req, res, next) => {
    const header = req.headers.authorization;
    const match = typeof header === "string" ? header.match(/^Bearer\s+(\S+)$/i) : null;
    if (!match) {
      challenge(res);
      return;
    }
    verifier
      .verify(match[1])
      .then((claims) => {
        if (!claims) {
          challenge(res);
          return;
        }
        const { isAdmin, isTeacher } = rolesOf(claims, clientRolesOf(claims));
        if (!isAdmin && !isTeacher) {
          res.status(403).json(rpcError(teachersOnly, -32003));
          return;
        }
        req.mcpClaims = claims;
        next();
      })
      .catch(next);
  };

  const json = express.json({ limit: "4mb" });

  router.post("/mcp", gate, json, async (req, res, next) => {
    try {
      const server = buildServer({
        claims: req.mcpClaims,
        tools: [...corpusTools({ unresolvedHandouts }), ...moduleTools, ...skillTools({ skillsOf, conventionsOf: () => loadConventions(skillsDir), instanceUrl })],
        skills: skillsOf(),
        resourceUrl,
      });
      // Stateless: no session id, one JSON answer per request.
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
      res.on("close", () => {
        transport.close().catch(() => {});
        server.close().catch(() => {});
      });
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (error) {
      next(error);
    }
  });
  // A stateless server holds no stream to resume and no session to end.
  router.all("/mcp", gate, (req, res) => {
    res.status(405).set("Allow", "POST").json(rpcError("Method not allowed: this endpoint is stateless and takes POST only.", -32000));
  });

  return {
    router,
    /** The `/ai` guide as it is served now, for the instance's start (design D7). */
    guide: () => aiPage({ resourceUrl, clientId, issuer: issuer() }),
    /** Hands the endpoint the exam module's tools (`examTools`) and its list of unresolved stored paths, once the module has started. */
    attach({ tools = [], unresolvedHandouts: handouts = null } = {}) {
      moduleTools = tools;
      unresolvedHandouts = handouts;
    },
    /** For the checks: the verifier's cache. */
    verifier,
  };
}
