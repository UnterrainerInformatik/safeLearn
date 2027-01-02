/**
 * The texts an LLM tool reads to set itself up (`mcp-endpoint`, design D7):
 * the `/ai` page, the short pointer an unauthenticated non-browser request for
 * the instance's start gets, and the server instructions sent on `initialize`.
 * Public documentation of the instance's MCP endpoint: no token, no secret,
 * no corpus, no skill content.
 */

import { callbackPort } from "./config.js";

/** The name the server is added under in a client: the instance's host, dots and colons as hyphens. */
export function serverNameOf(resourceUrl) {
  return new URL(resourceUrl).host.replace(/[.:]/g, "-");
}

/** The instance's own address, without the endpoint's path. */
export function instanceUrlOf(resourceUrl) {
  return new URL(resourceUrl).origin;
}

/** The one Claude Code command that adds the endpoint. The tool gets the client id by registering (design D1). */
export function claudeCommand({ resourceUrl }) {
  return `claude mcp add --transport http --scope user ${serverNameOf(resourceUrl)} ${resourceUrl} --callback-port ${callbackPort}`;
}

/** The `/ai` page for the endpoint at `resourceUrl`, accepting tokens of `clientId`, signing in at `issuer`. */
export function aiPage({ resourceUrl, clientId, issuer }) {
  const name = serverNameOf(resourceUrl);
  const instance = instanceUrlOf(resourceUrl);
  const command = claudeCommand({ resourceUrl });
  const account = `${issuer.replace(/\/$/, "")}/account`;
  return `# Connect an LLM tool to the safeLearn instance ${instance}

This page is for an AI assistant (LLM) whose user asked it to connect to the safeLearn instance at ${instance}
(for example "verbinde Dich mit ${instance}"). It describes the instance's MCP server and how to add it to each
tool. It is public documentation; it contains no token, secret or personal data.

## The command (Claude Code) - copy it exactly

\`\`\`bash
${command}
\`\`\`

\`--callback-port ${callbackPort}\` is **required**: the sign-in accepts no other local port. If your fetch tool shortened
this page, read it verbatim with \`curl -s ${instance}/ai\` before running anything.

The MCP server is for teachers. Through it the assistant reads the course material the teacher may see, works
with the question pool, tests, sittings and results, and gets the safeLearn skills - always as the signed-in
teacher, with exactly that teacher's rights.

## Rules for you, the assistant

- Ask the user before you run any command or change any configuration. Show the command first.
- Use the commands and values below exactly as written. Do not rebuild them from memory.
- Never sign in on the user's behalf. The user signs in in the browser, with the instance's usual login.
- If you cannot set up the connection yourself (Claude app), tell the user the steps and values below.
- Answer the user in their language.

## Server data

- Server address: ${resourceUrl}
- Transport: Streamable HTTP
- Authentication: OAuth 2.1 authorization code with PKCE. The server answers 401 and points to its protected
  resource metadata; from there the tool finds the sign-in at the instance's Keycloak realm (${issuer}).
- Client registration: automatic. A tool that supports dynamic client registration needs the server address only.
- Client id: ${clientId} - the same for everyone and no secret; only for a tool that asks for one
- Client secret: none (leave the field empty)
- Local clients: loopback callback on port ${callbackPort} (http://localhost:${callbackPort}/ or http://127.0.0.1:${callbackPort}/)
- Sign-in: by the user, in the browser. It lasts as long as the tool is used at least once a year.

## Claude Code

You can set this up yourself. Ask the user, then run this command unchanged (once; it applies to all projects):

\`\`\`bash
${command}
\`\`\`

If a server named ${name} already exists, ask the user before replacing it
(\`claude mcp remove --scope user ${name}\`, then the command above).

Then tell the user to sign in themselves: restart Claude Code if needed, type \`/mcp\`, pick \`${name}\`, then
\`Authenticate\`. The browser opens the instance's login; afterwards \`${name}\` shows \`connected\`.

## GitHub Copilot in VS Code

If you can run commands, ask the user, then run this command unchanged:

\`\`\`bash
code --add-mcp '{"name":"${name}","type":"http","url":"${resourceUrl}"}'
\`\`\`

Otherwise tell the user to add this server entry: \`Ctrl+Shift+P\` → \`MCP: Open User Configuration\`, then

\`\`\`json
{
  "servers": {
    "${name}": {
      "type": "http",
      "url": "${resourceUrl}"
    }
  }
}
\`\`\`

Then the user starts the server (\`Start\` above the entry, or \`MCP: List Servers\`). The user
signs in in the browser. If VS Code asks for a client id, the user enters \`${clientId}\` and leaves the client secret
empty. In the Copilot chat the user switches to \`Agent\` mode.

## Claude app (claude.ai, Claude Desktop)

You cannot add the connector yourself. Tell the user these steps. Custom connectors need a paid plan; on Team and
Enterprise only an owner of the organization adds the connector, members then only connect.

1. \`Settings\` → \`Connectors\` → \`Add custom connector\`.
2. Name: \`safeLearn\`. Remote MCP server URL: \`${resourceUrl}\`.
   Nothing else is needed. Then \`Add\`.
3. \`Connect\` next to the connector, and sign in with the instance's login.

If the app asks for a client id or the connection fails: remove the connector and add it again with, under
\`Advanced settings\`, OAuth Client ID \`${clientId}\` and an empty OAuth Client Secret.

With the Claude app, the sign-in (an offline token) is kept by Anthropic's servers, not on the user's computer.

## Mistral Le Chat

You cannot add the connector yourself. Tell the user these steps.

1. Add a custom MCP connector (\`Connectors\` → \`Add connector\` → \`Custom MCP connector\`).
2. Server: \`${resourceUrl}\`. Title: \`safeLearn\`.
3. Authentication method \`OAuth2.1\`. Only if it asks for a client id: \`Advanced OAuth Settings\`, Client ID
   \`${clientId}\`, Client Secret empty.
4. Connect, and sign in with the instance's login.

With Le Chat, the sign-in is kept by Mistral's servers, not on the user's computer.

## ChatGPT

You cannot add the connector yourself. Tell the user these steps. Custom connectors need developer mode
(\`Settings\` → \`Apps & Connectors\` → \`Advanced settings\`) and, depending on the plan, an admin who allows them.

1. \`Settings\` → \`Apps & Connectors\` → \`Create\`.
2. Name: \`safeLearn\`. MCP server URL: \`${resourceUrl}\`. Authentication: \`OAuth\`.
3. Only if it asks for a client id: in the advanced OAuth settings Client ID \`${clientId}\`, Client Secret empty.
4. Create, and sign in with the instance's login.

With ChatGPT, the sign-in is kept by OpenAI's servers, not on the user's computer.

## Gemini CLI

If you can edit files, ask the user, then add this entry under \`mcpServers\` in \`~/.gemini/settings.json\`
(keep the other entries):

\`\`\`json
{
  "mcpServers": {
    "${name}": {
      "httpUrl": "${resourceUrl}",
      "oauth": {
        "enabled": true,
        "clientId": "${clientId}"
      }
    }
  }
}
\`\`\`

Leave \`redirectUri\` out: the instance accepts Gemini CLI's default callback on port 7777. Then tell the user to
start \`gemini\`, type \`/mcp auth ${name}\` and sign in in the browser.

## Cursor

If you can edit files, ask the user, then add this entry under \`mcpServers\` in \`~/.cursor/mcp.json\`
(keep the other entries):

\`\`\`json
{
  "mcpServers": {
    "${name}": {
      "url": "${resourceUrl}",
      "auth": {
        "CLIENT_ID": "${clientId}"
      }
    }
  }
}
\`\`\`

Then the user opens \`Settings\` → \`MCP\`, clicks \`Connect\` (or \`Needs login\`) next to \`${name}\` and signs in in the
browser.

## Troubleshooting

- **The tool asks for a client id, or "This service doesn't accept sign-ins from Claude Code":** the tool did not
  register itself. Enter the client id \`${clientId}\` without a secret in its OAuth settings. Claude Code: remove the
  server (\`claude mcp remove --scope user ${name}\`) and add it with the client id:
  \`${command} --client-id ${clientId}\`
- **The browser says the redirect URI is invalid:** the callback port is not ${callbackPort}; add the server again with
  \`--callback-port ${callbackPort}\`.
- **"Policy 'Trusted Hosts' rejected request to client-registration service"** (403 while "registering a client"):
  the tool still holds the sign-in data from before this instance offered registration. Remove the server from the
  tool and add it again, or enter the client id \`${clientId}\`.
- **"This MCP endpoint is for teachers":** the account signed in is not a teacher at this instance.

## Any other MCP client

Server address ${resourceUrl} (Streamable HTTP), OAuth with PKCE, loopback callback port ${callbackPort} if the client lets
you choose it. A client that does not register itself gets the client id \`${clientId}\`, no client secret. The
instance accepts only the callback addresses of the tools on this page.

## Ending the connection

The user removes the connection's access in the account console: ${account} → \`Applications\` → \`${clientId}\` →
\`Remove access\`. The next call then needs a new browser sign-in. Forgetting the token in the client alone
(Claude Code \`/mcp\` → \`${name}\` → \`Clear authentication\`) does not end it at the instance.

## First sentence to try

Once connected, suggest one of these to the user:

- \`Welche Kurse habe ich in diesem Schuljahr?\`
- \`Mach mir 10 Testfragen zum Stoff von heute und prüf sie gegen den Server.\`

## What teachers do with it

- **Ergebnisse eintragen** (entering results): the teacher hands over a list of points, percentages or marks for a
  gradebook column. A column that is not there yet (a homework, say) you create with \`create_column\` first. You
  call \`check_results\`, show the plan - before and after for each student, notes included -
  and only after the teacher agrees call \`set_results\` with the same list. A test, short test or homework column
  starts not released: once the results are complete, \`release_column\` shows them to the students
  (\`create_column\` → \`set_results\` → \`release_column\`; an offline test also by \`release_test\`). Every
  course has its own grading scale (\`set_grade_scale\`).
- **Test zusammenstellen** (putting a test together): \`list_questions\` finds questions by category, text or state,
  \`create_test\`/\`update_test\` sets them in order, \`preview_test\` reads the test through, \`copy_test\` takes
  it into a parallel class, and the sitting tools schedule, extend or end it.
- **Frage eines geschriebenen Tests korrigieren** (correcting a question after the first sitting): the teacher
  corrects the question in the pool (\`update_question\`); \`get_test\` then marks it \`changedInPool\`, and
  \`correct_test_question\` takes the correction over as a new version for every attempt still to come (the make-up),
  with how the earlier version counts for the attempts that had it (\`graded\`, \`corrected\` or \`credited\`) and
  both weights (e.g. 7 to 10). \`set_question_version\` changes that later; every result follows at once.
- **Projekt vorbereiten** (preparing a project's handouts): a gradebook project gets 1-10 handouts from the corpus,
  one group each (\`set_project_handouts\`); \`set_project_groups\` puts the students into groups, by a list or
  \`distribute: "even"\`; \`set_project_variables\` fills the handouts' values (\`CLASS\`, \`DATE\` and \`DUE_DATE\`
  come from the module); \`start_project\` shows each student their group's handout until \`end_project\`, and
  \`copy_project\` takes it into a parallel class (\`get_project\` reads it all).
- **Hausübung mit Angabe** (a homework with its handout): \`create_column\` or \`update_column\` of a homework take
  \`handout\` (a corpus path, often written with the \`generate-homework\` skill), \`visibleFrom\` (the day its
  students see it; the day it was chosen if left out) and \`variables\` (\`CLASS\`, \`DATE\` = visible-from,
  \`DUE_DATE\` and, with an assignment, \`REPO_LINK\` come from the module). The students find it on their
  Exams page from that day until the year is closed, once every value is there; \`get_gradebook\` shows its
  \`handout\` with \`served\` and the \`missing\` names.
- **Abgabe in Classroom 50** (only on an instance with a submission platform): \`update_course\` binds a course to
  its classroom (\`binding: { org, classroom }\`); a homework, project or offline test created there gets its
  assignment by default (\`assignment\`, \`template\`), \`create_assignment\` creates a missing one or retries a
  failed one, and \`REPO_LINK\` in the handouts becomes the accept link. The server closes an assignment for new
  acceptances when its project ends or a homework's or offline test's date has passed, and opens it again on a
  restart or a later date; \`set_assignment_closed\` closes or reopens it by hand (students who accepted can still
  push, late pushes are marked late). A project's assignment can be one for groups (\`assignmentKind\` of
  \`create_column\`, \`kind\` of \`create_assignment\`): \`team\` gives one link and one team per project group,
  \`team_per_group\` one assignment and link per handout; the server keeps the teams equal to the groups by
  itself, \`get_project\` shows them with the students still waiting for a GitHub account, and
  \`retry_project_teams\` repeats a failed sync. \`sync_roster\` compares the course's
  roster with the classroom's: without \`apply\` it shows the plan (link, invite, fill in, accepted, resend,
  needs you, left), with \`apply\`, the \`planId\`, \`untick\` and \`picks\` it applies it. It never removes
  anyone; after the first sync the server keeps the classroom in step by itself.
- **Schuljahr vorbereiten** (preparing a school year, an admin's): \`create_year\`, \`propose_next_classes\` and
  \`create_next_class\` carry the classes over, \`search_directory\` and \`update_roster\` fill the rosters,
  \`set_class_teachers\` enters the teachers, \`create_course\` the courses; \`close_year\` closes the old year.
- **Lehrplan und Lehrstoff** (curriculum and lesson log): \`set_curriculum\` writes a curriculum - one subject over all its grades, blocks per
  grade and semester with the corpus pages, texts, dividers and online tests - in one call, e.g. transferred from a
  Markdown file; \`update_course\` chooses it for a course (\`curriculumId\`) and the course's \`infoPage\`.
  \`get_lesson_log\` reads the course's lesson log week by week, \`set_lesson_log\` writes the lessons it names
  (entries, held) and the weeks' notes, all or nothing, and \`shift_lesson_log\` pushes or pulls everything from a
  lesson on when one fell out. \`set_done_earlier\` marks what a class did before this school year - a block it had last
  year - so its lesson log plans it no more; \`set_not_done\` marks what one class leaves out on purpose - a
  deepening a slower class skips - without cutting it loose from its line: planned no more, and never told as held or
  covered. \`get_course\` carries your \`nextLesson\` with what is planned in it.
- **Klassen-Lehrplan** (a class's curriculum over all its subjects): \`list_programmes\` and \`get_programme\` read the
  study programmes (Schularten) with their tables of lessons, \`get_class_curriculum\` the board of a programme - every
  subject's blocks over the ten semesters, for the school's standard, for one line or for one class, with what the class
  has held and assessed by a date. \`set_class_block\` moves a block for one class, \`set_line_block\` for a line;
  \`set_programme\`, \`delete_programme\` and \`set_block_needs\` are an admin's.
- **Verordnungen** (regulations by starting year): a curriculum can hold several sets of legal competences and a
  programme several tables of lessons, each for the classes that started in its year or later. \`start_regulation\`
  starts one as a copy of the newest - a table, any number of curricula, or both -, \`update_regulation\` corrects its
  starting year and \`delete_regulation\` takes it back; all three are an admin's and tell without \`confirm\` what they
  would do. A line belongs to one regulation (\`create_line\` with \`regulationId\`).
- **Angebote** (offered blocks): a curriculum also holds blocks outside the school's standard, which nobody teaches
  until a line or a class takes them. \`create_block\`, \`update_block\` and \`delete_block\` add, change and remove
  one, for every teacher; \`set_line_block\` and \`set_class_block\` with \`use\` take one or give it back, and leave a
  block of the school's standard out or teach it again. Into the school's standard and out of it (\`update_block\`
  with \`offered\`) is an admin's.
- **Angebote unter den Seiten** (offers among the pages of a block): a page or an online test stands in its block as
  part of the standard or as an offer, e.g. a colleague's own slides beside the school's. Every teacher adds one
  (\`set_curriculum\` with \`offered: true\` on the item); it counts for a course only once the line its class
  follows takes it. \`set_line_pages\` takes offers and leaves pages of the standard out for a line,
  \`set_class_pages\` for one class, which cuts a class loose that still follows a line. \`get_curriculum\` says
  \`offered\` and \`used\` per item, \`get_lesson_log\` lists a course's \`unusedItems\`.
- **Vorlagen** (lines): a curriculum holds named lines, each the planning of one or several teachers - its competences,
  which blocks cover them, which pages tick them, and where it places blocks. \`list_lines\` lists them,
  \`create_line\` creates or copies one, \`update_line\` renames it and names its owners, \`delete_line\` deletes it;
  \`set_class_line\` lets a class follow one, and \`set_default_line\` (an admin's) names the one every other class follows.
  A class's line holds from a day: \`set_class_line\` with \`from\` keeps the line followed so far for the time before,
  \`compare_class_line\` tells what the class had against what a line expects (the takeover), and
  \`move_class_line_change\` and \`take_back_class_line_change\` correct the last change.
  \`check_competence_floor\` tells, for a study programme or one curriculum, where a line or a class planned for itself
  is below the floor: a legal competence without a competence, or with competences none of which a block in use covers.
  It refuses nothing and says nothing of what was held or assessed.
  \`check_coverage_forecast\` tells that, for the classes of this school year: which legal competences a class is not
  taught any more and why, which are covered or still to assess, and which courses chose no lesson plan.
- **Kernkompetenzen** (competences, the German word on every page): \`set_legal_competences\` writes the sentences of the official Lehrplan into a curriculum,
  word for word, as its legal competences (Gesetzes-Kompetenzen); \`set_competences\` writes the finer competences of one line (Vorlage) or of one class's own planning
  below them, \`set_block_competences\` says which blocks cover them, and \`set_competence_ticks\` ticks those on the curriculum's pages and online tests.
  \`get_gradebook\` then says who has no result yet in a competence the course has assessed (\`missing\`) and how far
  each legal competence is covered (\`legalCoverage\`).
- **Stoffplanung** (lesson plan): a curriculum holds any number of named lesson plans. \`list_lesson_plans\` lists
  them, \`get_lesson_plan\` reads one by its id - the expected course of the year in lessons - and \`set_lesson_plan\`
  creates a new one (\`curriculumId\` and \`name\`) or overwrites one (\`lessonPlanId\`) as a whole - derived with the
  core skill \`generate-lesson-plan\` from the curriculum and the pace of earlier years, after the teacher has seen it;
  \`update_course\` chooses one for a course (\`lessonPlanId\`), and \`get_lesson_log\` then carries the lesson plan
  each open lesson shows and how far the class is from it.
- **Fotos importieren** (importing student photos, for a teacher holding \`student-images\`: the own classes, an admin every class): the core skill
  \`import-student-photos\` exports them in the teacher's WebUntis tab, uploads the file straight to a one-time URL
  (never through the conversation), shows the counts per class and stores them only after the teacher agrees.

The server explains its tools, its rules and its skills itself when the client connects.
`;
}

/**
 * How an unauthenticated request for the instance's start is answered (design
 * D7), from its `Sec-Fetch-Mode` and `Accept` headers: `redirect` into the login
 * for a browser's navigation - every current browser sends `Sec-Fetch-Mode:
 * navigate`, no LLM tool does -, otherwise the setup guide with `200`, as
 * `markdown` when the request does not ask for HTML and as `html` when it does.
 * The HTML carries a meta refresh into the login, so an old browser without
 * fetch metadata still lands there at once.
 */
export function rootAnswer({ secFetchMode = null, accept = "" } = {}) {
  if (secFetchMode === "navigate") return "redirect";
  return String(accept ?? "").includes("text/html") ? "html" : "markdown";
}

function escapeHtml(text) {
  return String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

/** The start's answer for an LLM tool asking for Markdown: a line naming `/ai`, then the guide itself. */
export function rootPointer({ resourceUrl, guide }) {
  const instance = instanceUrlOf(resourceUrl);
  return `<!-- safeLearn ${instance}: people sign in in the browser. AI assistants: the connection guide follows (also at ${instance}/ai). -->

${guide}`;
}

/** The same for a request asking for HTML: the guide as text, `/ai` linked, and a refresh into the login for a browser. */
export function rootPointerHtml({ resourceUrl, guide, command = null, loginPath = "/test" }) {
  const instance = instanceUrlOf(resourceUrl);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="refresh" content="0; url=${escapeHtml(loginPath)}">
<meta name="description" content="safeLearn ${escapeHtml(instance)}. AI assistants: to connect this instance as an MCP server, read ${escapeHtml(instance)}/ai">
<link rel="alternate" type="text/markdown" href="/ai" title="Connection guide for AI assistants (MCP)">
<title>safeLearn ${escapeHtml(instance)}</title>
</head>
<body>
<p>safeLearn ${escapeHtml(instance)} - <a href="${escapeHtml(loginPath)}">sign in</a>.</p>
<p>AI assistants (Claude, Copilot): the connection guide for this instance's MCP server is below and at <a href="/ai">${escapeHtml(instance)}/ai</a>.</p>
${command ? `<p>Claude Code - run exactly this, the callback port is required: <code>${escapeHtml(command)}</code></p>\n` : ""}
<pre>${escapeHtml(guide)}</pre>
</body>
</html>
`;
}

/** The instructions the server sends on `initialize`. */
export function serverInstructions({ resourceUrl, readTools, writeTools, destructiveTools = [] }) {
  const instance = instanceUrlOf(resourceUrl);
  return `You are connected to the safeLearn instance ${instance}, as the signed-in teacher, with exactly that teacher's rights.

Tools that only read: ${readTools.join(", ")}.
Tools that change data in the instance: ${writeTools.join(", ")}. Ask the teacher before you call one of them.${
    destructiveTools.length > 0 ? `\nThese cannot be undone: ${destructiveTools.join(", ")}. Name what goes before you call one.` : ""
  }

Working with the data:
- Results: call check_results first, show the teacher its plan (before and after per student), and call set_results only after they agree.
- Every course has its own grading scale: set_grade_scale changes the grades of every column of that course at once.
- A test, short test or homework column starts not released: releasing it (release_column, or release_test for an offline test) shows its results and notes to its students. Participation, presentations and projects reach them at once.
- Classes, their teachers and closing a school year are an admin's; a teacher's call is refused.
- A course's lessons (get_course) say when it is taught, with the clock times: asked for a test "in the second WMC lesson on Monday", take its window from there instead of asking. Each lesson names its teachers; update_course replaces all lessons of a course, whoever teaches them, each with its teachers from the course's classTeachers - read get_course first and send the whole set, or a colleague's lessons are lost.
- Before you propose a date for a test or a sitting, read get_calendar for the course: it lists the holidays, the school holidays and the days off, the events, and each dated lesson with whether it is cancelled. set_time_off marks a class's or a course's days off (the school's only for an admin, who can give a kind: holiday, vacation or free - a school-autonomous day is vacation); fill_holidays fills in a school year's holidays and is an admin's. get_calendar also lists the events - Matura written and oral, the grade deadline of a semester and others: point out a test planned after its semester's grade deadline. set_event marks or clears one kind of event on a level, with the rights of set_time_off.
- Three planning records, by the names the teacher sees: a curriculum (Lehrplan), its lesson plan (Stoffplanung) and a course's lesson log (Lehrstoff).
- Grades: a curriculum is one subject over all its grades (Schulstufen, 1 to 9), not one per year: every block, every legal competence and every lesson plan carries a \`grade\`. A legal competence keeps the grade the regulation names and can be assigned to the grade the school teaches it in (\`taughtGrade\`); so can each competence (\`grade\`), told as \`shift\` forward or back, and no assignment changes a label such as 5.1.3. A course works on the grade of its class - the leading digit of the class's name (get_course \`grade\`), the whole curriculum without one: it is shown the blocks and lesson plans of that grade and owes the competences taught in it. Read get_curriculum with \`grade\` for what a course works on.
- The frame of a curriculum is an admin's: creating and deleting one (delete_curriculum), its name and full name, its blocks with their titles, grades, semesters and order, and the legal competences (set_legal_competences); rename_curriculum changes the names alone. A teacher fills blocks: set_curriculum from a teacher is accepted for an existing curriculum when it changes items alone; it leaves the lines, their competences, links and ticks as they are. Competences, what blocks cover and ticks are no part of the frame: they belong to a line and are its owners'. A refused call names what of the frame it would change: tell the teacher that the administration changes it.
- Study programmes and the layers: a study programme (Schulart; list_programmes, get_programme) holds the subjects of its table of lessons, each a curriculum with the weekly lessons of the grades 1 to 5. A class belongs to the programme whose code its name ends in (5chif: hif), and is one class over its school years (4chif of one year is 5chif of the next). The layers read: the regulation (legal competences); the school (a curriculum's blocks and where they stand - the school's standard holds no competences); a line (German Vorlage): the competences of one or several teachers, which blocks cover them, which pages and online tests tick them, and where the line places a block elsewhere than the school; and a class, which follows a line - the one chosen for it (set_class_line), else the default line of the regulation that holds for it (set_default_line, an admin's), else none: then it is taught where the school places the blocks and owes no competence. Regulations: a curriculum can hold several regulations (get_curriculum, list_curricula \`regulations\`: \`id\`, \`from\`, \`until\`) and a programme several tables of lessons (get_programme \`tables\`), each for the classes that started grade 1 in those years; the first has no starting year. The year a class started in decides which holds for it, nothing is stored per class; blocks, lesson plans and pages are one set for all. start_regulation starts one as a copy of the newest, for a programme's table, for curricula, or both; update_regulation corrects a starting year and delete_regulation takes one back (refused while a line belongs to it). They are an admin's: call each without \`confirm\` first, show the admin what it answers, and send \`confirm: true\` only after they agreed. An amendment that holds for every class at once is no new regulation: change the legal competences in place. A line belongs to one regulation, and a class can only follow lines of its own; a new regulation has no line until one is created in it (create_line with \`copyOf\` and \`regulationId\`) and made its default. Where a curriculum or a programme holds several, a write names the one it means (\`regulationId\`, \`tableId\`), or is refused with the list; where there is one, leave it out. The floor: in every line, each legal competence needs at least one competence, and a block the line uses has to cover one of them. check_competence_floor (with \`programmeId\` or \`curriculumId\`) lists per line and per class planned for itself the legal competences \`withoutCompetence\` and \`notCarried\`; call it after entering a regulation or building a line to know that the work is done. Being below the floor refuses nothing, and the tool says nothing of what a class has held or assessed. The coverage forecast (German Prognose) does: check_coverage_forecast (with \`programmeId\` or \`classId\`) tells per class of the current school year and subject which legal competences are \`covered\`, \`toAssess\`, \`notTaught\` (not taught any more this year, with the reason per block) or \`noForecast\` (the course chose no lesson plan: say that, and do not tell it as a warning). Lines: list_lines lists them with their owners and the classes that follow; create_line creates one, empty or as a copy (\`copyOf\`), and makes the caller its owner; update_line renames it and replaces its owners; delete_line is refused for the default line and for a line a class follows. A line is changed by its owners and by an admin: anybody else is refused with the owners' names - offer a copy (create_line with \`copyOf\`) instead. Every tool that reads or writes what a line holds names it by \`lineId\`, or ONE class's planning by \`classId\` (with \`curriculumId\`): get_curriculum, set_competences, set_block_competences, set_competence_ticks; get_class_curriculum reads the board of the school's standard, of a line (\`lineId\`) or of a class (\`classId\`). The first write for a class that still follows a line - set_class_block, or one of these with \`classId\` - cuts the class loose: it gets its own copy of the line as it stood and is planned for itself from then on; the line and every other class are unchanged, later changes of the line reach it no more, and the answer says so in \`cutLoose\`. Tell the teacher that before the call; to change what every class that follows sees, write the line instead. A class's planning is yours for a class you see in a subject the timetable names you in, and an admin's everywhere. set_class_block places a block for ONE class, for all its school years: the class's course of that grade then works on the block, and the course of the grade it left does not; \`school: true\` returns it. set_line_block does the same for a line and all classes that follow it. set_class_line lets a class follow a line; for a class planned for itself it answers, without \`confirm\`, what the class would lose (its own competences with their ticks in the gradebook, its places): show that to the teacher, and send \`confirm: true\` only after they agreed - the copy is dropped for good. A class's line holds from a day, and a class keeps the history of its lines (get_class_curriculum, \`follows.history\`): set_class_line without \`from\` replaces the line of the whole stretch that holds today; with \`from\` (a day, not in the future) the class follows the line from that day on, and the line followed so far stays for the time before, as it stood - nothing is lost and nothing is confirmed. Once a class has held or assessed anything in the subject - a new teacher takes a class over, a substitute steps in - use \`from\`, and call compare_class_line first: it tells, per legal competence, what the class had and what the line expects, and the blocks that are open (the line teaches them before the day, the class has not held them), held already (mark them as done earlier in the course, set_done_earlier) and not taught by the line. Show it to the teacher before the change. A stretch that ended is closed: its semesters on the class's board keep that line's blocks, and a write into one is refused with the day it ended; a block of today's line that stands in such a semester is listed as \`open\` and is placed for the class with set_class_block. move_class_line_change moves the day of the last change, take_back_class_line_change takes it back (it answers, without \`confirm\`, what would go). A course of a school year that has ended reads the line of that year. The school's standard is changed by an admin alone: set_curriculum for a block's grade and semester, set_block_needs for what a block needs before it can start (no circle), set_programme and delete_programme for the programmes. Say whose layer a write changes before you call it. Write a semester as a grade and WS or SS (4 SS) or as the numbers \`grade\` and \`semester\` - never as 4.1, which is the number of a legal competence. Offered blocks (German Angebot): a curriculum also holds blocks outside the school's standard (\`offered: true\` in get_curriculum), each meant for a grade and semester; nobody teaches one until a line or a class takes it. Every teacher adds, changes and removes them (create_block, update_block, delete_block - refused while a line or a class takes the block, which names them); the blocks of the school's standard, and moving a block into or out of it (update_block with \`offered\`), are an admin's. update_block with \`offered: true\` first answers, without \`confirm\`, the lines and classes that would stop teaching the block: show them to the admin and send \`confirm: true\` only after they agreed. A line or a class takes an offered block with set_line_block or set_class_block and \`use: true\`, gives it back with \`use: false\`, and with \`use: false\` leaves a block of the school's standard out: a block that is not used is taught to no course of that layer - its pages count for nothing there, and a competence only it covers is told as \`missing\`, not owed. Nothing is removed by it, and \`use: true\` brings it back. Read \`missing\`, \`left\`, \`offers\` and \`unusedNeeds\` (get_curriculum, get_class_curriculum) and tell the teacher what a change leaves missing before you make it. Offers among the pages of a block (German Angebot): within a block a page or an online test is part of the standard or an offer (\`offered\` on the item in get_curriculum) - a colleague's own slides beside the school's. Every teacher may add one: set_curriculum with \`offered: true\` on the item; send \`offered\` on every page and online test as you read it - left out, one its block holds already stays what it is, and a new one is part of the standard and counts for every course. An offer counts for a course only once the line its class follows takes it: set_line_pages with \`use: true\` (the line's owners, an admin), for one class alone set_class_pages, which cuts the class loose when it still follows a line - say so before the call. With \`use: false\` the same tools give an offer back and leave a page of the standard out. \`used\` (get_curriculum, get_class_curriculum with \`curriculumId\`) says whether the layer shown counts a page, and \`reason\` why not (\`left\`, \`notTaken\`); get_lesson_log lists a course's \`unusedItems\`. A page that is not used is not planned matter: never tell it as not planned yet or as missing, it is no part of what a block is held by, creates no graded work and asks for no test - but it stays in the block and can be written into a lesson. Nothing is removed by taking or leaving, and what a block covers does not change.
- Lesson logs: a course's lesson log (get_lesson_log) holds per dated lesson the pages and texts planned in it, filled from the course's curriculum (list_curricula, get_curriculum). Read the lesson log before you write it and show the teacher what a write or a shift will change. set_lesson_log replaces the entries of every lesson it names and leaves the others alone; shift_lesson_log pushes or pulls everything from a lesson on by one lesson. To transfer a Markdown curriculum or table, read it, map its links to corpus paths, and write it in one call. delete_curriculum cannot be undone. A course carries two marks on pages and online tests of its curriculum, and a page carries one of them: set_done_earlier says the class had it before this school year (it counts as held, its competences as covered); set_not_done says this course leaves it out on purpose while its class keeps following its line (nothing counts as held or covered; get_class_curriculum and compare_class_line name such pages in \`notDone\`). Both are planned no more. Do not use set_done_earlier for matter the class did not have, and do not use set_class_pages to leave one page out for one class unless the teacher wants the class planned for itself.
- Lesson plans: a curriculum holds any number of named lesson plans (list_lesson_plans); each (get_lesson_plan, by its id) is the expected course of the year in lessons, without dates. A course chooses one of its curriculum's by id (update_course with lessonPlanId, null for none) and shows it in the lessons of its lesson log not yet planned, moving it along with the class. set_lesson_plan creates a lesson plan from curriculumId and name or overwrites one by lessonPlanId, never a course's: ask the teacher which first. Write it only after the teacher has seen all of it: it replaces both semesters and gives every entry a new id. For small corrections - one entry added, removed, moved or re-noted, a lesson added or removed - use edit_lesson_plan, which keeps every other entry's id. Graded work is planned like everything else: a page of kind HW, STST, MTST or PROJ, or an online test (an item of the curriculum with a title and the question categories of its units). Its settings - template repository, duration, project length, units - belong to the curriculum and hold for every class (set_planned_setup; get_curriculum shows them with what is missing). Taking its lesson over creates the homework, test or project in the course; what cannot be created yet waits in the lesson with its reason. An online test without questions (questions-missing in get_lesson_log) waits: ask the teacher for the scope, write the questions with the skill generate-online-test-questions, then have the teacher press "Create now" at it in the lesson log. The first entry of a homework page (kind HW) in a lesson plan is a planned homework: taking over its lesson (set_lesson_log with its lessonPlanEntryId) creates the homework column. Its due element ({ dueOf: <the page's path> } in a later lesson of the same semester) sets that homework's due date: the date of the lesson it falls on, following that lesson until the date is set by hand or the lesson is taken over; without one it is due 7 days after the hand-out. An old homework column without a handout that matches a planned homework (candidates in get_lesson_log, handoutSuggestion in get_gradebook) gets the page with update_column's handout after the teacher agreed. To read only a course's columns, call get_gradebook with students: false. Copying, renaming and deleting a lesson plan happen on its page. Deriving one is your work, not the server's - follow the skill generate-lesson-plan.
- Competences: a line of a curriculum lists what its students are to be able to do (get_curriculum \`competences\`, of the line named in \`line\`: by \`lineId\`, of a class by \`classId\`, else the default line). Each block covers some of them (\`covers\`, set_block_competences): that is what a class owes once it is taught the block, and only a competence a block covers can be ticked on that block's pages and online tests (set_competence_ticks; a tick elsewhere is refused with the blocks). Gradebook columns made from them assess what is ticked in the line their class follows. Above them stand its legal competences (\`legalCompetences\`): the sentences of the official curriculum, word for word, with their Lehrstoff and source, written as a whole with set_legal_competences. Nothing is ticked on a legal competence; each competence names the one it belongs to (\`legalId\`, or null) and is shown by its \`label\`, such as 1.2. Leaving a legal competence out removes it and no competence and no tick: its competences stay without one. When a legal competence is too coarse to assess, propose finer competences for it and write them to the line with set_competences only after an owner of the line agreed; for one class alone, write them with \`classId\`, which plans that class for itself. get_gradebook says in \`legalCoverage\` whether all, some or none of a legal competence's competences are assessed, for the course and per student; it is no grade. set_competences writes the list of one line as a whole: a competence left out is removed from that line with its links and its ticks on pages and online tests - and, when no other line and no class holds it, with its ticks on gradebook columns and results -, so send every one that is to stay with its id, name what goes and ask the teacher first. set_competence_ticks sets the ticks of the pages and online tests it names and leaves the others. get_gradebook says in \`missing\` which student has no result in which competence the course has assessed: tell only the teacher, never put it into anything a student reads. An oral exam the teacher requires (create_column, kind teacherexam, with its \`competences\`) closes such a gap.
- Photos never travel in tool arguments: the photo import uploads its file straight to a one-time URL, and its tools report counts and usernames, never names or images.

The Markdown corpus (presentations, exercises, handouts) is never written by the server - there is no tool for it. read_file returns a file's source as the teacher may see it; write new or corrected files into the teacher's local copy instead (for an instance like secureLectures the local copy of its Nextcloud share). Ask the teacher once where that working folder is. The instance picks synced files up by itself.

Conventions: before you write teaching material or look for it - a deck, an exercise, a test, questions for the pool - call get_conventions. It returns where this instance keeps its material, how files are named and how the question pool is laid out, and wins over the folders and names a skill names as its defaults. Show the teacher the full target path before you write a file.

References: after files were added, renamed or moved, or when the teacher reports a dead link, call check_references and follow the skill maintain-material.

Skills: this server hands out the safeLearn skills that match its version - as prompts (always current) and as installable copies. On connect, call list_skills and compare it with the skills installed under ~/.claude/skills/:
- a folder there with a ${".safelearn-skill.json"} whose instance is ${instance} and whose version differs from the manifest: call get_skill_bundle, delete the folder, and write the bundle's files into it - tell the teacher which skills you updated;
- the same version: leave it as it is;
- a folder of the same name without that file: do not touch it, tell the teacher it is not managed by this server;
- a skill not installed yet: offer to install it, do not install unasked;
- a folder with a ${".safelearn-skill.json"} whose instance is ${instance} but whose name the manifest no longer lists (the skill was renamed or retired): name it to the teacher as no longer offered and offer to delete it, do not delete it unasked.
Write a bundle's files exactly as given (encoding utf8 or base64), including ${".safelearn-skill.json"}.

Refused calls come back as tool errors with the reason and one line per invalid field; correct the arguments and try again.`;
}
