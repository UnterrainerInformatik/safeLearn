# mcp-endpoint Specification

## Purpose

Lets a teacher connect an LLM tool such as Claude Code to a safeLearn instance by naming its address, sign in in the browser with the instance's own login, and then act on the instance through MCP with exactly that teacher's rights.

## Requirements

### Requirement: The MCP endpoint exists only where the deployment switches it on

The instance SHALL serve an MCP server over Streamable HTTP at `/mcp` only when the deployment sets `MCP=on` and signs in through Keycloak. With any other value, or with `AUTH=none`, `/mcp`, the protected resource metadata and `/ai` SHALL be answered as any other path the instance does not serve.

#### Scenario: An instance without the switch

- **WHEN** an instance runs without `MCP=on` and a client posts to `/mcp`
- **THEN** it gets the same answer as for an unserved path and no MCP session is created

#### Scenario: An anonymous instance

- **WHEN** an instance runs with `AUTH=none` and `MCP=on`
- **THEN** the endpoint stays off and the instance says so in its start-up log

### Requirement: A call without a valid token is challenged toward the instance's login

A request to `/mcp` without a bearer token, or with one that is not currently valid, SHALL be answered with `401` and a `WWW-Authenticate: Bearer` header whose `resource_metadata` names the instance's protected resource metadata. That document SHALL be served without sign-in at `/.well-known/oauth-protected-resource/mcp` and at `/.well-known/oauth-protected-resource`, and SHALL name the endpoint's public URL as `resource` and the instance itself as its only authorization server, whose metadata leads sign-in and tokens to the instance's Keycloak realm.

#### Scenario: First contact from Claude Code

- **WHEN** an MCP client posts `initialize` to `/mcp` without a token
- **THEN** it receives `401` with the metadata URL, reads the metadata, finds the instance as authorization server, and from its metadata the realm's sign-in

#### Scenario: An expired token

- **WHEN** a client calls with an access token that has expired
- **THEN** it receives `401` with the same challenge and no tool runs

### Requirement: Signing in happens in the browser at the instance's identity provider

The instance SHALL rely on a pre-registered public client of its realm, with PKCE and a fixed loopback callback, so that an MCP client opens the person's browser for the ordinary login of that realm. The MCP client SHALL never receive the person's password, and the endpoint SHALL never see it.

#### Scenario: A teacher authenticates from Claude Code

- **WHEN** a teacher triggers authentication for the configured server in Claude Code
- **THEN** the browser shows the instance's usual login, and after it Claude Code holds a token and the server shows as connected

### Requirement: A token is accepted only if it was issued for the MCP endpoint

The endpoint SHALL verify every bearer token with the identity provider on each request (or from a cache no longer than the token's remaining lifetime) and SHALL accept it only if it is active and its audience contains the endpoint's client. A token issued to another client of the same realm SHALL be refused with `401`.

#### Scenario: A token of another application

- **WHEN** a client presents an active token of the same realm issued for a different client without the MCP audience
- **THEN** the call is refused with `401` and nothing runs

### Requirement: An MCP call carries the roles the person would have in the browser

Roles for an MCP call SHALL be resolved from the verified token by the same rules as a browser session of the same person (client roles, directory groups, the person's own name, admin), without the student view. Every tool SHALL decide on those roles exactly as the matching browser route decides.

#### Scenario: Same rights as on the web page

- **WHEN** a teacher who may not see a file in the browser asks through MCP to read it
- **THEN** the tool refuses it as the browser route would

### Requirement: The endpoint serves teachers and admins only

Only a caller acting as a teacher or admin SHALL get past `initialize`. Any other verified caller SHALL be refused with `403` and a message saying the endpoint is for teachers; the refusal SHALL change nothing.

#### Scenario: A student connects

- **WHEN** a student signs in and their client calls `/mcp`
- **THEN** the call is refused with `403` and no tool is listed

### Requirement: The server tells the client how to work with it

On `initialize`, the server SHALL send instructions that name the instance, say which tools change data in the instance and which only read, name the tools whose changes cannot be undone (taken from the tools' destructive annotation, not from a fixed list), state that the server never writes the Markdown corpus and that presentations are written by the client into the teacher's local copy, and tell the client to check its installed skills against the server's skill manifest. They SHALL also state: that a course's grading scale changes the grades of every column of that course at once; that results are checked and the plan shown to the teacher before they are entered; that releasing a test shows its results and notes to its students; that class and teacher tools and closing a year are an admin's; that photos never travel in tool arguments and are reported as counts, never names. They SHALL tell the client to read the instance's conventions before it writes or looks for teaching material.

#### Scenario: Instructions on connect

- **WHEN** a client completes `initialize`
- **THEN** the result carries instructions including the corpus rule and the skill check

#### Scenario: Destructive tools named from their annotations

- **WHEN** a client completes `initialize`
- **THEN** the instructions name every tool marked destructive, among them `end_sitting`, `close_year` and `delete_test`, and no tool that is not marked destructive

#### Scenario: The new hints

- **WHEN** a client completes `initialize`
- **THEN** the instructions mention checking results before entering them, the per-course scale, the release, the admin-only tools and the photo rule

#### Scenario: The conventions are named

- **WHEN** a client completes `initialize`
- **THEN** the instructions name the tool that returns the instance's conventions and say to read them before writing material

### Requirement: An LLM can set itself up from the instance's address

The instance SHALL serve, without sign-in, a page at `/ai` in plain Markdown that tells an LLM tool how to connect: the endpoint URL, the client id, the callback port, the exact Claude Code command, the step that opens the browser, and pointers for VS Code and the Claude app. An unauthenticated request for the instance's start that is not a browser's navigation SHALL be answered with the content of `/ai`, so the bare address is enough for an LLM tool, while a browser still goes to the login without visible delay.

#### Scenario: "verbinde Dich mit https://htl.dev"

- **WHEN** a teacher tells Claude Code to connect to the instance's address and Claude Code fetches it without a session
- **THEN** the response itself holds the guide (the content of `/ai`), enough to add the server and start the browser login

#### Scenario: A person opens the instance in a browser

- **WHEN** a person without a session opens the instance's address in a browser
- **THEN** they land at the login as before

### Requirement: A connection lasts as long as it is used

A sign-in through the MCP client SHALL stay valid without a new browser login for as long as the client uses it at least once within 365 days. The person SHALL be able to end it at any time in the identity provider's account console, after which the next call is challenged with `401`.

#### Scenario: Months later

- **WHEN** a teacher who signed in in September uses the tools again in February
- **THEN** the client renews its token silently and no browser opens

#### Scenario: Access removed

- **WHEN** the teacher removes the client's access in the account console
- **THEN** the next call is answered with `401` and needs a new browser login

### Requirement: A tool gets the client id without the user typing it

The instance SHALL publish, without sign-in, authorization server metadata that names a registration endpoint of its own and, for sign-in and tokens, the endpoints of its Keycloak realm. The registration endpoint SHALL answer a well-formed registration with the instance's configured public client id and without a secret. It SHALL create no client and store nothing. A malformed registration SHALL be refused with `400`. Which callback addresses are accepted SHALL remain the decision of the realm's client. Where the MCP endpoint is off, these addresses SHALL be answered as any other path the instance does not serve.

#### Scenario: The Claude app

- **WHEN** a teacher adds a custom connector with the endpoint's URL and nothing else
- **THEN** the app opens the instance's usual login, and after it the connector shows the teacher's tools

#### Scenario: Two tools register

- **WHEN** two tools register one after the other
- **THEN** both receive the same client id, and the realm holds no new client

#### Scenario: A callback the realm does not list

- **WHEN** a tool registers with a callback the realm's client does not allow and then starts the sign-in
- **THEN** Keycloak refuses the sign-in, and no code is sent to that address

#### Scenario: Without an identity

- **WHEN** a registered tool calls `/mcp` without a token
- **THEN** it is answered with `401`, as before

### Requirement: A tool set up with the client id keeps working

A tool that was connected with the client id entered by hand SHALL keep working after the instance offers registration, at most after one new sign-in. `/ai` SHALL keep naming the client id for tools that do not register themselves.

#### Scenario: Connected before

- **WHEN** Claude Code was added with `--client-id` and signed in before the change is deployed
- **THEN** its next call succeeds, or asks once for a sign-in and succeeds after it
