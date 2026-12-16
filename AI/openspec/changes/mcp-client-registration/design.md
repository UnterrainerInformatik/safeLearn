## Context

Today `/.well-known/oauth-protected-resource/mcp` names the realm as the only authorization server. A client reads the realm's metadata there, finds a `registration_endpoint`, and is refused by Keycloak's "Trusted Hosts" policy, or asks the user for a client id. `/ai` therefore spells the id out for every tool.

The realm's metadata (read 2026-12-16): `authorization_response_iss_parameter_supported: true`, and no `none` among `token_endpoint_auth_methods_supported`, although public clients work.

## Goals / Non-Goals

**Goals**

- A tool that supports dynamic registration connects with the endpoint's URL alone.
- No new client in any realm, no state in safeLearn.

**Non-Goals**

- Accepting callbacks the realm's client does not list. A new tool still needs its callback added there.
- Proxying sign-in or tokens. Passwords, codes and tokens go between the tool, the browser and Keycloak, as today.
- Client ID Metadata Documents. They need the authorization server's support; to be looked at again when Keycloak offers it as a stable feature. The MCP draft deprecates dynamic registration in their favour, so D1 keeps the route easy to remove.

## Decisions

**D1 - A registration that hands out the existing client.** `POST /mcp-oauth/register` answers `201` with `client_id: MCP_CLIENT_ID`, `token_endpoint_auth_method: "none"`, the grant types `authorization_code` and `refresh_token`, and the `redirect_uris` the tool sent. It never returns a secret. It checks the form only: a JSON body of at most 16 KB with at least one `redirect_uris` string, otherwise `400 invalid_redirect_uri` or `invalid_client_metadata`. Whether a callback is allowed stays Keycloak's decision at sign-in.
*Alternative:* opening Keycloak's registration for trusted hosts. Rejected: one client per tool and user in the school's realm, and every one needs the audience mapper.

**D2 - The instance as authorization server.** The protected resource metadata names the instance's origin. `/.well-known/oauth-authorization-server` and `/.well-known/openid-configuration` answer the realm's metadata, read once Keycloak is discovered and kept, with `issuer` (the instance's origin), `registration_endpoint` and `token_endpoint_auth_methods_supported: ["none"]` replaced. `authorization_response_iss_parameter_supported` is left out, see D3. The other endpoints are the realm's own URLs. If the realm's metadata cannot be read, the route answers `503` and tries again on the next request.

**D3 - The issuer in the sign-in's answer.** Keycloak adds `iss=<realm>` to the redirect after sign-in. A client that checks it (RFC 9207) compares it with the instance's origin and refuses. Keycloak can leave it out per client ("Exclude Issuer From Authentication Response"). The exported client file and both realms get that setting. It is harmless: the check guards clients that talk to several authorization servers with one callback, and PKCE stays on.

**D4 - Try it before building on it.** Whether the Claude app, Claude Code and VS Code accept a metadata document whose endpoints lie on another host is not documented. Task 1 tries it on the demo instance with a throwaway version. If the Claude app refuses, the change stops there and Gerald decides.

**D5 - Claude Code keeps its port.** Keycloak matches the loopback port literally, so `--callback-port 33418` stays in the command even if `--client-id` can go. The command keeps both unless the trial shows that the shorter one works, because `/ai` gives it to an LLM that copies it anyway.

## Trial (2026-12-16, demo instance, commit 98f50f3)

- Deployed without the attribute of D3: the demo realm still sends `iss`.
- **Claude Code:** Gerald tested it and reports that it works. `/ai` therefore names the command without `--client-id` (D5); the port stays.
- **MCP SDK client:** registration, sign-in, token and `tools/list` succeed with the URL alone, against a local instance and the demo realm.
- **Claude app:** not tested. Gerald closed the point; should it fail, it becomes a new bug.

## Risks / Trade-offs

- [Connected tools see another authorization server and ask for a new sign-in] -> Checked in task 1 with a tool connected before the change. A single new sign-in is acceptable and is announced; a tool that stops working is not.
- [Keycloak 27 removes the setting D3 relies on] -> Found 2026-12-16 in Keycloak's upgrade notes: "Exclude Issuer From Authentication Response" (`exclude.issuer.from.auth.response`) is deprecated since 26.8 and ignored from 27 on. From then on a client that checks `iss` refuses the sign-in, also one set up with the client id, because it reads the same metadata. `unterrainer` runs on 25.0.2. **Open: Gerald decides how to deal with it.**
- [The open route is called by anyone] -> It returns a public constant, stores nothing, and bounds the body. The same id stands on `/ai`.
- [A tool caches a failed registration] -> `/ai` keeps the fallback with the client id.

## Migration Plan

1. Set the attribute in the demo realm, deploy safeLearn, connect from the Claude app.
2. Set it in `unterrainer`, merge to secureLectures, connect again on htl.dev.

Rollback is the previous image; the attribute can stay.

## Open Questions

- None that block the proposal. Whether Claude Code's command gets shorter is decided by the trial (D5).
