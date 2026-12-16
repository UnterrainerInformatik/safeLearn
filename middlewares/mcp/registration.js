/**
 * How an LLM tool gets the client id without its user typing it
 * (`mcp-endpoint`, change mcp-client-registration): the instance publishes
 * authorization server metadata of its own, which is the realm's with a
 * registration endpoint that answers every tool with the one public client
 * the realm already has.
 *
 *   GET  /.well-known/oauth-authorization-server   open: the authorization server metadata (RFC 8414)
 *   GET  /.well-known/openid-configuration         open: the same document
 *   POST /mcp-oauth/register                       open: `MCP_CLIENT_ID` as a public client (RFC 7591)
 *
 * Nothing is created and nothing is stored, here or in Keycloak. Sign-in and
 * tokens go between the tool, the browser and the realm, never through here,
 * and whether a callback is allowed is decided by the realm's client.
 */

import express from "express";

/** Where a tool registers. */
export const registrationPath = "/mcp-oauth/register";

/** The largest registration read; a tool's is well below one kilobyte. */
export const registrationLimit = "16kb";

/**
 * The realm's metadata as the instance publishes it (design D2): the instance
 * is the issuer and the place to register, the client is public, and every
 * other endpoint stays the realm's own. `iss` in the authorization response is
 * not announced, since it would name the realm (D3).
 */
export function authorizationServerMetadata(realmMetadata, instanceUrl) {
  const { authorization_response_iss_parameter_supported: _announced, ...metadata } = realmMetadata;
  return {
    ...metadata,
    issuer: instanceUrl,
    registration_endpoint: `${instanceUrl}${registrationPath}`,
    token_endpoint_auth_methods_supported: ["none"],
  };
}

/** What is wrong with the form of a registration, as RFC 7591 names it, or null. */
function registrationProblem(body) {
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    return { error: "invalid_client_metadata", error_description: "The registration must be a JSON object, sent as application/json." };
  }
  const uris = body.redirect_uris;
  if (!Array.isArray(uris) || uris.length === 0 || uris.some((uri) => typeof uri !== "string" || uri === "")) {
    return { error: "invalid_redirect_uri", error_description: "redirect_uris must name at least one callback address." };
  }
  return null;
}

/**
 * The routes for the instance at `instanceUrl`, handing out `clientId`.
 * `realmMetadata()` answers the realm's metadata once Keycloak is discovered,
 * and nothing or an error before; it is asked again until it answers.
 */
export function registrationRoutes({ instanceUrl, clientId, realmMetadata }) {
  const router = express.Router();
  let published = null;

  const metadata = (req, res) => {
    res.set("Cache-Control", "no-store");
    if (!published) {
      let realm = null;
      try {
        realm = realmMetadata();
      } catch {
        // Not discovered yet: the next request asks again.
      }
      if (!realm) {
        res.status(503).json({ error: "temporarily_unavailable", error_description: "The instance's Keycloak realm cannot be read yet." });
        return;
      }
      published = authorizationServerMetadata(realm, instanceUrl);
    }
    res.json(published);
  };
  router.get("/.well-known/oauth-authorization-server", metadata);
  router.get("/.well-known/openid-configuration", metadata);

  router.post(
    registrationPath,
    express.json({ limit: registrationLimit }),
    (req, res) => {
      res.set("Cache-Control", "no-store");
      // With another content type the parser read nothing.
      const problem = registrationProblem(req.is("application/json") ? req.body : null);
      if (problem) {
        res.status(400).json(problem);
        return;
      }
      res.status(201).json({
        client_id: clientId,
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code", "refresh_token"],
        redirect_uris: req.body.redirect_uris,
      });
    },
    // The parser's own refusals: malformed JSON, or more than the limit.
    (error, req, res, next) => {
      if (!(error.status >= 400 && error.status < 500)) {
        next(error);
        return;
      }
      res.status(400).set("Cache-Control", "no-store").json({
        error: "invalid_client_metadata",
        error_description: error.type === "entity.too.large" ? `The registration is larger than ${registrationLimit}.` : "The registration is not valid JSON.",
      });
    }
  );

  return router;
}
