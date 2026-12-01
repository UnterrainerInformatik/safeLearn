/**
 * Who calls the MCP endpoint (`mcp-endpoint`, design D2 and D3).
 *
 * The caller proves itself with a bearer token issued by the instance's realm
 * to the public MCP client. The token is introspected - under the
 * application's own confidential client, as the directory search does - and
 * accepted only while it is active, not expired, and its audience names the
 * MCP client: a token issued to another application of the same realm proves
 * nothing here. A browser session never authorizes a call; a cookie is not
 * even looked at.
 *
 * Introspection results are kept by the token's hash until the token expires,
 * and never longer than a minute, so a session revoked at the identity
 * provider stops working within that minute.
 *
 * A verified caller becomes a request-like object the existing permission
 * code reads as it reads a browser session (`mcpRequestFor`): same roles, by
 * the same rule, and the teacher view instead of stored preferences.
 */

import { createHash } from "node:crypto";

import { deriveRoles } from "../keycloak-middleware.js";
import { fixedPreferences, fullRoleSet } from "../../permission-context.js";

/** How long an introspection is trusted at most. */
export const maxCacheMs = 60 * 1000;

/** How many verified tokens are kept at most; the oldest go first. */
const maxCacheEntries = 1000;

function tokenHash(token) {
  return createHash("sha256").update(token).digest("hex");
}

/** Whether the token's audience (`aud`, a string or a list) names `clientId`. */
export function audienceNames(claims, clientId) {
  const aud = claims?.aud;
  if (typeof aud === "string") return aud === clientId;
  return Array.isArray(aud) && aud.includes(clientId);
}

/**
 * A verifier of bearer tokens for the client `clientId`. `introspect(token)`
 * resolves to the claims of an active token or null (`introspectToken` in
 * `directory-service.js`; the checks pass their own). `verify(token)` resolves
 * to the claims of an acceptable token, or null for every kind of refusal -
 * missing, inactive, expired, foreign audience, failed introspection - which
 * the endpoint answers alike.
 */
export function createTokenVerifier({ introspect, clientId, now = () => Date.now() }) {
  const cache = new Map();

  function remember(key, claims, until) {
    if (cache.size >= maxCacheEntries) {
      const at = now();
      for (const [cachedKey, entry] of cache) {
        if (entry.until <= at) cache.delete(cachedKey);
      }
      while (cache.size >= maxCacheEntries) cache.delete(cache.keys().next().value);
    }
    cache.set(key, { claims, until });
  }

  return {
    async verify(token) {
      if (typeof token !== "string" || token.length === 0) return null;
      const key = tokenHash(token);
      const cached = cache.get(key);
      if (cached && cached.until > now()) return cached.claims;
      cache.delete(key);

      const claims = await introspect(token);
      if (!claims) return null;
      const expiresAt = typeof claims.exp === "number" ? claims.exp * 1000 : null;
      if (expiresAt === null || expiresAt <= now()) return null;
      if (!audienceNames(claims, clientId)) return null;
      remember(key, claims, Math.min(expiresAt, now() + maxCacheMs));
      return claims;
    },
    /** For the checks: how many tokens are held. */
    get size() {
      return cache.size;
    },
  };
}

/**
 * The roles of a verified token, by the rule of a browser session: its
 * directory groups, its display name and its client roles for the
 * application's client (`clientRoles`, read by the caller from the claims).
 */
export function rolesOf(claims, clientRoles) {
  return fullRoleSet({
    groups: deriveRoles(claims?.ldap),
    name: claims?.name ?? null,
    clientRoles,
    username: claims?.preferred_username ?? null,
  });
}

/** The views an MCP call is judged by: the teacher view, never the student view. */
export const mcpViews = Object.freeze({ vt: 1, ve: 0, va: 1 });

/**
 * A request-like object for one MCP call by the holder of `claims`, shaped as
 * the permission code reads a browser session's request: `req.user` with the
 * token's claims as `accessTokenDecoded`, the directory groups as
 * `rolesCalculated`, and the display name. It carries no access token and no
 * Keycloak config, so the permission context never asks the account endpoint
 * for stored preferences; `views` stand in for them.
 */
export function mcpRequestFor(claims, views = mcpViews) {
  return {
    user: {
      sub: claims.sub,
      preferred_username: claims.preferred_username,
      name: claims.name,
      ldap: claims.ldap,
      accessTokenDecoded: claims,
      rolesCalculated: JSON.stringify(deriveRoles(claims.ldap)),
    },
    headers: {},
    query: {},
    params: {},
    body: {},
    path: "/mcp",
    originalUrl: "/mcp",
    isAuthenticated: () => true,
    [fixedPreferences]: { ...mcpViews, ...views },
  };
}
