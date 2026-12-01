/**
 * Whether this instance serves the MCP endpoint (`mcp-endpoint`), decided once
 * at start-up from the environment.
 *
 * The endpoint exists only with `MCP=on`, an identity provider (`AUTH` other
 * than `none`), the public client id the endpoint accepts tokens of
 * (`MCP_CLIENT_ID`) and the endpoint's public URL (`MCP_RESOURCE_URL`). Any
 * value missing keeps it off, and the start-up log says which. `SKILLS_DIR`
 * names the folder of the instance's own skills; it is optional, and an
 * instance without it offers the core skills alone.
 */

import path from "node:path";

/** Where the instance's skills are mounted when `SKILLS_DIR` does not say otherwise. */
export const defaultSkillsDir = "/app/skills-instance";

/** The callback port the local MCP clients are told to use; Keycloak matches it literally. */
export const callbackPort = 33418;

/**
 * Decides from `env` and the instance's auth mode. Answers
 * `{ enabled: true, clientId, resourceUrl, skillsDir }`, or
 * `{ enabled: false, reason }` with the line the start-up log prints, or
 * `{ enabled: false, reason: null }` when the switch is simply off. Pure, so a
 * test can ask it without starting anything.
 */
export function resolveMcpConfig(env = process.env, mode = "keycloak") {
  const switched = String(env.MCP ?? "").trim().toLowerCase();
  if (switched !== "on") {
    return { enabled: false, reason: null };
  }
  if (mode !== "keycloak") {
    return {
      enabled: false,
      reason: `MCP endpoint: off - MCP=on needs an identity provider, and this instance runs with AUTH=${mode}.`,
    };
  }
  const missing = [];
  const clientId = String(env.MCP_CLIENT_ID ?? "").trim();
  if (!clientId) missing.push("MCP_CLIENT_ID");
  const resourceUrl = String(env.MCP_RESOURCE_URL ?? "").trim();
  if (!resourceUrl) missing.push("MCP_RESOURCE_URL");
  if (missing.length > 0) {
    return { enabled: false, reason: `MCP endpoint: off - MCP=on, but ${missing.join(" and ")} ${missing.length === 1 ? "is" : "are"} not set.` };
  }
  let parsed;
  try {
    parsed = new URL(resourceUrl);
  } catch {
    return { enabled: false, reason: `MCP endpoint: off - MCP_RESOURCE_URL "${resourceUrl}" is not a URL.` };
  }
  const skillsDir = String(env.SKILLS_DIR ?? "").trim() || defaultSkillsDir;
  return {
    enabled: true,
    clientId,
    // Without a trailing slash, as the metadata and the challenge name it.
    resourceUrl: parsed.href.replace(/\/$/, ""),
    skillsDir: path.resolve(skillsDir),
  };
}
