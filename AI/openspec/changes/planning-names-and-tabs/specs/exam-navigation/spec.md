## MODIFIED Requirements

### Requirement: The bar leads to the question pool and the tests

At the right end of the bar, apart from the path, the bar SHALL carry tabs. **Exams** (German *Prüfungen*) and **Questions** (German *Fragen*) SHALL be there at all times. While a course is chosen, **Gradebook** SHALL stand before them and open the course's sheet for the semester chosen, or for today's semester. Questions SHALL open the question browser. Exams SHALL open the test list of the chosen course, which holds its online and offline tests and its projects. With no course chosen, it SHALL open the tests of every course of the chosen school year, grouped by class and course. The tab and the title of the page it opens SHALL name exams without restricting them to online tests. Every tab SHALL keep what is chosen in the bar, so that the bar on the page it opens shows the same school year, class and course. The tab of the page being shown SHALL be marked as the current one.

#### Scenario: From the gradebook to the pool

- **WHEN** a teacher on the gradebook of `WMC 4BHIF 2026/27` uses Questions
- **THEN** the question browser opens, and its path still shows `2026/27`, `4BHIF` and `WMC`

#### Scenario: Tests without a course

- **WHEN** a teacher with only `2026/27` chosen uses Exams
- **THEN** the tests of every course of `2026/27` are listed, grouped by class and course

#### Scenario: The button's name

- **WHEN** a teacher with German as their language opens the gradebook
- **THEN** the bar's tabs read `Notenbuch`, `Prüfungen` and `Fragen`, and the page Prüfungen opens is titled `Prüfungen`

#### Scenario: Back to the gradebook

- **WHEN** a teacher on the test list of `WMC 4BHIF` uses the Gradebook tab in March
- **THEN** the whole-year sheet of `WMC 4BHIF` opens and the Gradebook tab is marked

#### Scenario: A teacher in student view

- **WHEN** a teacher in student view opens any module page
- **THEN** no tab is shown, as no bar is shown

### Requirement: A page's heading names the page, its title names the record first

The heading of a teacher page of the module SHALL name what the page is ("Gradebook", "Exams", "Class"), without repeating the school year, class or course the bar shows. The browser title SHALL name the record first and the page after it, such as "4AHIF WMC – Gradebook" or "4AHIF – Class". A page that names no record SHALL carry its name alone. Up to 700 px the heading SHALL be smaller than at full width.

#### Scenario: The gradebook's heading

- **WHEN** a teacher opens the winter-semester gradebook of `WMC 4AHIF 2026/27`
- **THEN** the heading reads `Gradebook` and the browser title reads `4AHIF WMC – Gradebook`

#### Scenario: The question pool

- **WHEN** a teacher opens the question pool with no course chosen
- **THEN** the heading and the browser title read `Questions`

#### Scenario: A course's lesson log

- **WHEN** a teacher opens the plan page of `WMC 4AHIF`
- **THEN** the heading reads `Lesson log` and the browser title reads `4AHIF WMC – Lesson log`

## REMOVED Requirements

### Requirement: The bar leads to the grading scale

**Reason**: Decided on 2026-12-18 that the bar carries fewer tabs. The grading scale belongs to a course and is changed rarely, so it moves to the course's page. The start page without its own line of links, and the photo import that follows the bar, move into the requirements "The bar opens lists of further pages" and "A course's page leads to its grading scale and its seating plan".
**Migration**: A course's page links to the grading scale. The scale's address `/exam/scale?course=<id>` is unchanged. The photo import is in the bar's Misc list.

## ADDED Requirements

### Requirement: The bar opens lists of further pages

After its tabs, the bar SHALL carry two entries that open a list, drawn like the tabs and opened, moved through and closed by mouse and keyboard as the bar's positions are:

- **Planning** (German *Planung*) SHALL list **Curriculum**, **Lesson plan** and **Lesson log**. With a course chosen that uses a curriculum, Curriculum SHALL open that curriculum, Lesson plan SHALL open that curriculum's lesson plan, and Lesson log SHALL open the course's lesson log. With a course chosen that uses no curriculum, Curriculum SHALL open the list of curricula, Lesson plan SHALL be left out, and Lesson log SHALL open the course's lesson log. Without a course chosen, the list SHALL hold Curriculum alone, opening the list of curricula. Lesson log SHALL be left out without configured periods, as the course's plan is.
- **Misc** (German *Allfälliges*) SHALL list **Seating plan** while a class is chosen, which opens the class's plan as a popup (`seating-plan`); **Calendar**, which opens the calendar of the chosen school year; and **Photos** for a session that may import photos, which opens the photo import. An entry that does not apply SHALL be left out. A list without entries SHALL NOT be shown.

The entry whose page is being shown SHALL be marked, and so SHALL the list entry that holds it. The bar's line on a phone SHALL name that page, such as "Lesson plan". Every entry SHALL keep what is chosen in the bar. The photo import SHALL follow the bar as the question pool does: a choice made in the bar while it is shown SHALL keep that page open, with the bar showing the new choice, until the teacher chooses an overview in the path or another tab. The module's start page SHALL NOT carry a separate line of links to the module's pages.

#### Scenario: Planning with a course

- **WHEN** a teacher with `WMC` of `4BHIF` chosen, which uses the curriculum `WMC 4`, opens Planning and chooses Lesson plan
- **THEN** the lesson plan of `WMC 4` opens, the bar still shows `4BHIF` and `WMC`, and Planning is marked

#### Scenario: Planning without a course

- **WHEN** a teacher with only `2026/27` chosen opens Planning
- **THEN** the list holds Curriculum alone, and it opens the list of curricula

#### Scenario: By keyboard

- **WHEN** a teacher focuses Misc, presses Enter, moves down with the arrow keys and presses Enter on Seating plan
- **THEN** the class's seating plan opens as a popup, and Esc closes the list without choosing

#### Scenario: Choosing a class on the photo import

- **WHEN** an admin on the photo import chooses `4BHIF` in the bar
- **THEN** the photo import stays open, its path shows `4BHIF`, and Misc is marked

#### Scenario: A teacher who may not import photos

- **WHEN** a teacher without the right to import photos and with no class chosen opens Misc
- **THEN** the list holds Calendar alone

#### Scenario: The start page

- **WHEN** a teacher opens `/exam/`
- **THEN** the page has no line of links to the scale or the pool; they are reached through the bar and a course's page

### Requirement: A course's page leads to its grading scale and its seating plan

A course's page SHALL offer, beside its link to the gradebook, its config sheet and the language its tests are presented in, a link to the course's **Grading scale** and a **Seating plan** button that opens its class's plan as the bar's entry does. The grading scale SHALL keep what is chosen in the bar, as before.

#### Scenario: To the scale

- **WHEN** a teacher on the page of `WMC 4BHIF` follows Grading scale
- **THEN** the grading scale of `WMC 4BHIF` opens, with the bar still showing `4BHIF` and `WMC`

### Requirement: The planning records carry fixed names

The three planning records SHALL carry these names in every text a reader sees, in English and in German: a curriculum (`curriculum`) **Curriculum** / *Lehrplan*; the expected course of a curriculum's year in lessons (`lesson-forecast`) **Lesson plan** / *Stoffplanung*; a course's dated lessons with their entries (`lesson-plan`) **Lesson log** / *Lehrstoff*. This SHALL apply to headings, browser titles, buttons, links, the mark on an entry shown from the lesson plan, warnings, undo notices and the students' pages. The words *Forecast*, *Prognose* and *Stundentabelle* SHALL NOT appear in them. The specifications keep their own terms: where a specification says *forecast*, the page says Lesson plan, and where it says a course's *plan*, the page says Lesson log.

#### Scenario: German headings

- **WHEN** a teacher with German as their language opens a curriculum, its forecast page and a course's plan page
- **THEN** the headings read `Lehrplan`, `Stoffplanung` and `Lehrstoff`

#### Scenario: The mark on a lesson

- **WHEN** a course's plan shows an entry from its curriculum's forecast in an open lesson
- **THEN** the entry is marked `Lesson plan` (German `Stoffplanung`), not `Forecast`

#### Scenario: A student's page

- **WHEN** a German-speaking student opens their course's plan from `/exam/my`
- **THEN** the link and the heading read `Lehrstoff`
