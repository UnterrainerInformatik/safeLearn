## Why

A class is taught along its course's lesson log: the plan names, lesson by lesson, the pages of the corpus that are read. The reader does not know this. Its sidebar shows the folders, and what comes next is the next file. A student who opens a page cannot see whether it was held, when it is due or what follows in their course, unless they leave the material for the lesson log's page.

Students keep the tree and the search over everything. The course's plan becomes the guide they are led by.

Follows `reader-theme-foundation`, which gives the sidebar and the page the places this change fills. The mock `.impeccable/mocks/reader/tabellenbuch.html` shows both views.

## What Changes

- The sidebar has two views, "Lesson log" (German "Lehrstoff") and "All pages", and a switch between them. The search stands above both and always searches the whole corpus.
- The lesson log view shows one course: last week, this week and what comes after, each lesson with its date, its entries as links to the pages the reader may read, their kinds, a mark for what was held and a mark for today. Days off and holidays stand in their place. Earlier weeks unfold on request.
- A reader with more than one course chooses the course in the view. A teacher chooses among the courses they teach.
- The view and the course last chosen are remembered with the reader's other preferences.
- A reader with a course that has a plan starts in the lesson log view. A reader without one sees the tree and no switch: an anonymous reader, an instance without the exam module, a student on no roster.
- A page that stands in the chosen course's plan shows a line below the top bar: the course, the lesson it belongs to, and what stands before and after it in the plan. At its end the page offers the entry before and the entry after, by the plan.
- A page that is not in the chosen course's plan shows no line, and before and after follow the order of its folder. If it stands in the plan of another course of the reader, one line says so and offers the change of course; the reader is not switched without asking.
- The reader does not depend on the exam module: the guide is asked for by the page after it is shown, and a failure leaves the tree.
- Nothing is sent that the students' lesson log page would not show the same reader.

## Capabilities

### New Capabilities

- `reader-lesson-guide`: the lesson log view of the sidebar, the choice of course, the line on a page and its before and after, the fallback where there is no plan, and what is remembered.

### Modified Capabilities

- `page-navigation`: the sidebar has two views and a switch; a page offers the page before and the page after.
- `lesson-plan`: the students' plan of a course is also served as data for the reader's sidebar, with the rights of the students' page.

## Impact

- `exam/`: a route that answers a reader's courses and one course's lesson log around a date, built on what the students' page reads; `exam/client/` keeps its page.
- `obsidian.js`: the sidebar's two views, the line on a page, before and after at the end of a page; the order of a folder for the fallback.
- `obsidian-page.js`: fetches the guide, fills the view, follows the clock for "today" and "held".
- `reader-preferences.js`: the sidebar's view and the course.
- `i18n/en.json`, `i18n/de.json`: the new labels, with the wording the lesson log's page already uses.
- Tests: checks with the exam module on (`useExamModule`) for a student with one course, with two, and on no roster; for a teacher; for an instance without the module. The second demo accounts get whatever role the first get.
- `docs-exam-module.md`, `AI/architecture.md`: the reader reads the lesson log.
