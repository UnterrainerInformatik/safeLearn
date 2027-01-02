## MODIFIED Requirements

### Requirement: The planning records carry fixed names

The three planning records SHALL carry these names in every text a reader sees, in English and in German: a curriculum (`curriculum`) **Curriculum** / *Lehrplan*; the expected course of a curriculum's year in lessons (`lesson-forecast`) **Lesson plan** / *Stoffplanung*; a course's dated lessons with their entries (`lesson-plan`) **Lesson log** / *Lehrstoff*. This SHALL apply to headings, browser titles, buttons, links, the mark on an entry shown from the lesson plan, warnings, undo notices and the students' pages. The words *Forecast*, *Prognose* and *Stundentabelle* SHALL NOT appear in them. The one thing named *Forecast* / *Prognose* is the coverage forecast (`coverage-forecast`), which is none of the three records: its own texts use the word, and no text uses it for a lesson plan or a lesson log. The specifications keep their own terms: where a specification says *forecast*, the page says Lesson plan, and where it says a course's *plan*, the page says Lesson log.

#### Scenario: German headings

- **WHEN** a teacher with German as their language opens a curriculum, its forecast page and a course's plan page
- **THEN** the headings read `Lehrplan`, `Stoffplanung` and `Lehrstoff`

#### Scenario: The mark on a lesson

- **WHEN** a course's plan shows an entry from its curriculum's forecast in an open lesson
- **THEN** the entry is marked `Lesson plan` (German `Stoffplanung`), not `Forecast`

#### Scenario: A student's page

- **WHEN** a German-speaking student opens their course's plan from `/exam/my`
- **THEN** the link and the heading read `Lehrstoff`

#### Scenario: The coverage forecast

- **WHEN** a teacher with German as their language opens the sheet of a subject on a class's board
- **THEN** the coverage forecast stands there as `Prognose`, and the lesson plan is still named `Stoffplanung`
