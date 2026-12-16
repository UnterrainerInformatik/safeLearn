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

### Requirement: The instance states its conventions for material

An instance SHALL be able to state in one text, kept with its skill extensions, where its teaching material lies, how files are named, and how its question pool is laid out. A read-only tool SHALL return that text as it currently is, so an edit is visible on the next call without a restart. An instance without such a text SHALL answer that it has none and that the skills' defaults apply. The text SHALL never be offered as a skill, and SHALL be available only to the callers the endpoint admits.

#### Scenario: secureLectures

- **WHEN** a teacher's client asks htl.dev for the conventions
- **THEN** it receives the text naming the `TOPICS/` layout, the kinds and the question pool's layout

#### Scenario: An instance without conventions

- **WHEN** a client asks an instance that states none
- **THEN** the answer says so and names the skills' defaults as valid, and the call is not an error

#### Scenario: An edit in the share

- **WHEN** the conventions are edited and a client asks again
- **THEN** it receives the edited text

### Requirement: Core skills follow the instance's conventions

A core skill that writes or looks for teaching material SHALL read the instance's conventions first and SHALL use the places and names they state. Where they say nothing, or where no server is connected, the skill SHALL use its own default folder and names. Before writing, the skill SHALL name the full target path to the teacher. A skill's check and build scripts SHALL NOT refuse a file for its name or its folder.

#### Scenario: An exercise on secureLectures

- **WHEN** a teacher asks for an exercise for the fourth JPA unit of the 4th year
- **THEN** the skill writes it as `TOPICS/WMC 4/(04) JPA/(04) <Title> (EXE).md`, with the topic folder as it is named in the share

#### Scenario: Building on the unit's deck

- **WHEN** a teacher asks for a handout of the second JPA unit on secureLectures
- **THEN** the skill reads the presentations and the exercises with position 02 from the JPA folder of `TOPICS/WMC 4/`

#### Scenario: No conventions

- **WHEN** the same exercise is asked for on an instance without conventions
- **THEN** the skill writes it into its default folder with its default name

#### Scenario: Checking a file with the instance's name

- **WHEN** a skill's check script runs on a file named by the conventions
- **THEN** it reports problems of the content only

### Requirement: Questions are generated per teaching unit

Where the conventions lay the question pool out by teaching unit, the skill for online test questions SHALL write its questions for a unit from all of that unit's material and SHALL place them in the unit's existing category. It SHALL write 4 questions per unit unless told otherwise, and for a unit that already has questions only as many as are missing, none of them repeating an existing one. Asked for several units, it SHALL write one set per unit.

#### Scenario: A whole topic

- **WHEN** a teacher asks for questions on `JPA (04)` and `JPA (05)`, both without questions
- **THEN** the file holds 4 questions in each of the two units' categories and passes the import's check without a new category

#### Scenario: A unit with two questions

- **WHEN** the unit already has two questions
- **THEN** the skill writes two more on points the existing ones do not cover
