# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Teachers** at a secondary technical school (HTL) are the primary users of everything beyond reading. They write their material in Obsidian and use SafeLearn to publish it, to run classes, courses, a gradebook, a question pool and tests, and to plan the year.
- **Students** read the material on a computer, tablet or phone, write online tests, and see their own results and their courses' lesson logs.
- **Admins** are teachers with extra rights: classes, their teachers, the school calendar and the year change.

Teachers work with the planning pages (curriculum, lesson plan, lesson log) in three situations:

- **Preparing at a desk**, on a large screen and without hurry: laying out the year, distributing material over lessons.
- **In the lesson**, on a laptop and under time pressure: marking entries as held, continuing an entry, noting homework.
- **Through an LLM over MCP**: much of the planning is created with the MCP tools; the pages are then where a teacher checks and corrects the result.

A phone is not a primary situation for teachers on the planning pages. It is one for students.

## Product Purpose

SafeLearn unifies a teacher's material as Markdown, edited in Obsidian, and serves it to students as an authenticated website. From the same files it produces a page, a printable document and a presentation. With the exam module it also holds what surrounds the material: classes and courses, the gradebook, the question pool, online and offline tests, the school calendar, and the planning of a subject over the year.

Success is a teacher who keeps one source for everything taught and one place for everything recorded, and a student who always finds the current material and knows where the course stands.

## Positioning

- **Server-side authentication and permissions.** Nothing is sent to a reader who may not see it; a block a reader may not see is removed on the server. This is why SafeLearn runs its own server.
- **Permissions inside the content.** A directive in the Markdown restricts a file or a block, per role and per time window.
- **One source, three renderings.** Page, document and presentation come from the same file.
- **Planning drawn from the material itself.** Curricula, lesson plans and lesson logs hold pages of the corpus, so the plan links to what is actually taught.

## Operating Context

- One Docker image in three tiers: publishing without a login (`AUTH=none`), roles with Keycloak, and the exam module with one SQLite database (`EXAM_MODULE=on`). Each tier contains the one below it.
- Teachers write in Obsidian with the SafeLearn plugin; the site is the reader.
- An LLM tool such as Claude Code connects to an instance over the MCP endpoint, with the signed-in teacher's rights.
- No client-side framework and no build step for the application code; pages are rendered on the server, with plain JavaScript modules in the browser.
- Schools run it on their own machine. The school's clock is Vienna, as the server answers it.

## Capabilities and Constraints

- The interface is in English or German; dates and numbers follow the reader's chosen format (Austrian or British). Every text has a translation or a fallback. Page content is never translated.
- Light and dark mode, and a reader's own choice of font, size and line spacing (OpenDyslexic included).
- Fixed terms for the three planning records, on every page: **curriculum** (*Lehrplan*), **lesson plan** (*Stoffplanung*) and **lesson log** (*Lehrstoff*). The code and the addresses call a lesson plan a forecast.
- Material kinds carry fixed tags and colours: TECH, PRES, EXE, ROUT and any other kind. Colour is never the only sign.
- On the planning pages every page and text is a brick lying in a tray; a brick is moved by dragging or with Alt+Arrow keys.
- Every field saves as it changes. An action that can be taken back offers Undo; a destructive one is confirmed according to its damage.
- A failure of the exam module never stops the reader.
- Behaviour is specified in OpenSpec specs under `AI/openspec/specs/`; a change to behaviour goes through an OpenSpec change.

## Brand Commitments

- The name SafeLearn and its logo (`logo-64.png` to `logo-512.png`).
- Module pages look like SafeLearn pages (spec `exam-foundation`).
- One wording for one thing (spec `exam-ui-conventions`).

## Evidence on Hand

- Screenshots of the reader in `docs-images/`.
- A screenshot harness for the teacher area in `AI/ui-review/shots/`, which seeds an instance and shoots pages at 1440 and 390 px, light and dark; `planning.mjs` covers the three planning pages and the students' lesson log.
- The documentation `docs-*.md`, above all `docs-exam-module.md`.
- A demo instance at https://safelearn.unterrainer.info.
- No testimonials, usage figures or studies exist; none are to be invented.

## Product Principles

1. **The tool disappears into the task.** A teacher in a lesson must reach what they need without reading the interface.
2. **One source.** Material is written once and referenced everywhere; nothing is copied into the plan.
3. **Nothing is lost by a slip.** Fields save as they change, and what can be taken back offers Undo.
4. **What a reader may not see is not sent.**
5. **The interface and the MCP tools are two ways to the same records.** What an LLM wrote must be checkable and correctable on the page.

## Accessibility & Inclusion

No external standard is adopted. What binds is what the specs state, above all:

- `reading-legibility`: legible glyphs, a dark theme legible over a long session, fonts the deployment ships.
- `exam-ui-conventions`: controls are large enough and named.
- `planning-bricks`: the planning pages fit a phone and read in both modes; colour is never the only sign; every drag has a keyboard equivalent.
