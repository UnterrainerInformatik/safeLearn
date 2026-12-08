# skill-distribution Specification

## Purpose

Makes the safeLearn instance the source of the Claude skills that work with it: core skills that ship with safeLearn and instance extensions kept in the instance's content, handed to connected clients and kept current there.

## Requirements

### Requirement: Core skills ship with safeLearn, extensions with the instance

The instance SHALL offer two sets of skills: core skills, which ship with the application version and target safeLearn itself (presentations, online and offline tests, question import, exercises, handouts, translation, the import of student photos from WebUntis), and instance extensions, read from a skills folder the deployment mounts read-only, apart from the corpus so that no skill is ever rendered as a page. An extension SHALL NOT replace a core skill of the same name; such a name SHALL be skipped and named in the start-up log. An instance without the folder SHALL offer the core skills alone.

#### Scenario: secureLectures

- **WHEN** a teacher connects to htl.dev
- **THEN** the skills list holds the core skills and secureLectures' extensions, each marked with its set

#### Scenario: A colliding extension

- **WHEN** the extensions folder holds a skill named like a core skill
- **THEN** the core skill is offered and the extension is skipped with a log line

#### Scenario: The photo import skill

- **WHEN** any instance lists its skills
- **THEN** the core skills include `import-student-photos`

### Requirement: A skill is a folder in the Agent Skills layout

Each skill SHALL be a folder holding a `SKILL.md` with `name` and `description` front matter, plus any supporting files (rules, templates, examples, assets). The instance SHALL read only that layout and SHALL refuse a folder without a valid `SKILL.md`, naming it in the log.

#### Scenario: A folder without SKILL.md

- **WHEN** the extensions folder holds a folder lacking `SKILL.md`
- **THEN** it is not offered and the log names it

### Requirement: Skills are offered as prompts that are always current

Every offered skill SHALL be available as an MCP prompt whose content is the skill's current `SKILL.md`, with its supporting files reachable as MCP resources, so a client uses the instance's current version without installing anything. A change to an extension SHALL be visible on the next listing without a restart.

#### Scenario: An extension is edited

- **WHEN** a teacher edits an extension's `SKILL.md` in the instance's share and a client lists prompts again
- **THEN** the client receives the edited version

### Requirement: Skills can be installed locally and kept current

The instance SHALL publish a manifest of all offered skills with name, set, and a content version that changes whenever any file of the skill changes, and SHALL hand out each skill as a bundle of its files. A client following the server instructions SHALL compare its installed copies with the manifest on connect and replace those whose version differs. Installed copies SHALL carry the instance and version they came from.

#### Scenario: A stale local copy

- **WHEN** a client holds `generate-presentation` at an older version than the manifest names
- **THEN** it fetches the bundle and replaces its copy

#### Scenario: An unchanged skill

- **WHEN** a client's copy has the manifest's version
- **THEN** it is left as it is

### Requirement: Skills are handed only to teachers and admins

The skill listing, prompts, resources, manifest and bundles SHALL be available only through the MCP endpoint, to the same callers the endpoint admits.

#### Scenario: Fetching a bundle without signing in

- **WHEN** a request asks for a skill bundle without a valid token
- **THEN** it receives the endpoint's `401` challenge and no skill content

### Requirement: A skill carries no credentials

No skill SHALL contain a credential. A skill that needs one SHALL carry only a template of its keys (`env/<skill>.env-template`) and SHALL read the values from a file on the teacher's computer outside the working folder and every share (`~/.config/safelearn/env/<skill>.env`), indexed in `~/.config/safelearn/env/ENV.md`. The instance SHALL never offer a file named `*.env` or a hidden file of a skill folder. A skill SHALL reach the instance's own pages through the MCP tools, never through a login of its own.

#### Scenario: A real credential file in an extension folder

- **WHEN** an extension folder holds `env/leowiki.env` beside its template
- **THEN** the bundle, the resources and the version leave the `.env` file out, and the template is offered

#### Scenario: First use of a skill that needs a login

- **WHEN** a teacher runs `check-da-aba` and `~/.config/safelearn/env/check-da-aba.env` does not exist
- **THEN** the skill copies the template there with mode 600, adds its row to `ENV.md`, and asks the teacher to fill in the values instead of taking them in chat
