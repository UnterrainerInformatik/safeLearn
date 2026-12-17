# question-pool Specification

## Purpose
Defines the shared pool of multiple-choice questions: how it is filled once from the existing Moodle export, what a question is, and how teachers browse and choose from it.

## Requirements

### Requirement: The pool is shared and the database is its only source of truth

All teachers SHALL work on one pool. After the one-time import, questions SHALL change only through the module (the question editor). There SHALL be no re-import over existing questions and no export.

#### Scenario: A second import is attempted

- **WHEN** the import is run against a database that already holds imported questions
- **THEN** it refuses and changes nothing

### Requirement: A question has a type, two languages and correct flags

A question SHALL be one of `multichoiceset` (several correct answers), `multichoice` (exactly one correct answer), `truefalse` or `freetext` (an answer the student writes). It SHALL carry its short title and its text in German and in English, a category, and any images it embeds. A question of the first three types, a choice question, SHALL carry each answer's text in German and in English and a correct flag per answer. A `freetext` question SHALL carry no answers and no correct flags. It SHALL carry a model solution in German and in English. A question SHALL count in a test with the weight that test gives it (`online-test`, `offline-test-questions`). In an online test, a choice question SHALL be graded all-or-nothing by the module. In a test on paper, every question SHALL be graded by a teacher with a grade from 1 to 5.

#### Scenario: A multichoice question with two correct answers

- **WHEN** a question of type `multichoice` is saved with two answers flagged correct
- **THEN** it is refused, because a `multichoice` question has exactly one

#### Scenario: A free-text question

- **WHEN** a teacher saves a `freetext` question "Erkläre den Unterschied zwischen PUT und PATCH" with its English text and a model solution in both languages
- **THEN** the pool holds it as a `freetext` question without answers, with both model solutions

#### Scenario: One question, two weights

- **WHEN** a question has the weight 1 in one test and the weight 3 in another
- **THEN** the pool holds one question, and each test counts it with its own weight

### Requirement: The import pairs the German and English files by position and refuses a mismatch

The import SHALL read the German and the English Moodle XML file, pair their questions by position, and SHALL verify for every pair that type, number of answers and correct-answer pattern agree. If any pair disagrees, the import SHALL import nothing and SHALL report every disagreeing position. Questions of type `essay` SHALL be dropped and counted in the report.

#### Scenario: The current files

- **WHEN** the import is run on the two files under `htl-claude/moodle-quiz-questions/` as measured on 2026-10-16
- **THEN** 94 questions are imported into 22 categories and the report states that 9 `essay` questions were dropped

#### Scenario: A pattern mismatch

- **WHEN** position 40 has three correct answers in German and two in English
- **THEN** nothing is imported and the report names position 40

### Requirement: Imported text is sanitized and images are resolved

The import SHALL sanitize question and answer HTML with the same sanitizer the renderer uses, dropping Moodle's inline styles. Images embedded as `@@PLUGINFILE@@` with base64 data SHALL be stored by the module and served only through it, to sessions allowed to see the question. The hint in the question text that states how many answers are correct SHALL be preserved.

#### Scenario: A question with an embedded image

- **WHEN** a question embedding an image is imported
- **THEN** the stored question shows the image, the image is served from the module, and no base64 blob remains in the text

#### Scenario: The answer-count hint

- **WHEN** a question text contains "(2 richtige Antworten)"
- **THEN** the imported question text still contains it

### Requirement: Teachers browse the pool by category with a preview

A teacher SHALL be able to browse the pool by its category tree, search question texts, narrow the shown questions to one type with a type selector, and open a preview showing the question in either language. The preview SHALL mark a choice question's correct answers and SHALL show a free-text question's model solution. The type selector SHALL offer every type and all types together, SHALL default to all types, and SHALL combine with the search and the category chosen. Every question in the list SHALL show its type. Students SHALL have no access to the pool, its preview or its images outside a test they are writing.

Each question in the list SHALL take two lines: its name with its type and its marks on the first, the beginning of its text on one line on the second. Every mark SHALL explain itself when pointed at or focused. The list SHALL show a question's category path only while no category is chosen. At a window of 1440 × 900 px without a course chosen, the list SHALL show at least ten questions. Below a width of 1200 px the preview SHALL lie over the list instead of standing beside it, and SHALL be closable, returning the focus to the question it shows. The list SHALL span the whole width of its column in every browser, however short its questions; the question SHALL take the width the counts and dates leave, and their heads SHALL break rather than widen their columns. Every question SHALL have its own control that opens its preview at any width and never chooses it. Below 1200 px with a course chosen, a click anywhere else on the row, its name included, SHALL only choose it. When the window grows past 1200 px, the preview beside the list SHALL show the question clicked last; when it shrinks below, an open preview SHALL NOT lie over the list on its own.

#### Scenario: A student requests the pool

- **WHEN** a student requests the question browser or a question's preview
- **THEN** the request is refused

#### Scenario: Only free-text questions

- **WHEN** a teacher chooses `freetext` in the type selector while the category "HTTP und REST" is chosen
- **THEN** the list shows only the free-text questions of "HTTP und REST" and its subcategories

#### Scenario: Previewing a free-text question

- **WHEN** a teacher previews a free-text question in English
- **THEN** the preview shows its English text and its English model solution, marked as the model solution, and no answers

#### Scenario: Ten questions at a glance

- **WHEN** a teacher opens the pool without a course at 1440 × 900 px and the chosen category holds 22 questions
- **THEN** at least ten questions are visible in the list, each in two lines, and none shows the category path

#### Scenario: The path across categories

- **WHEN** a teacher searches the whole pool without a chosen category
- **THEN** each listed question shows its category path before the beginning of its text

#### Scenario: A narrow window

- **WHEN** a teacher at a window 1100 px wide opens the preview of a question and closes it again
- **THEN** the preview lies over the list while open, the list keeps its width, and after closing the focus is on that question's row

#### Scenario: One short question on a wide screen

- **WHEN** a teacher opens a category holding one question with a short name and text at a window 1920 px wide
- **THEN** the list's table spans the whole list, and the question takes most of its row

#### Scenario: Choosing over a narrow window, then widening it

- **WHEN** a teacher with a course chosen clicks a question's row at a window 1100 px wide and then widens the window to 1440 px
- **THEN** the question is chosen, no preview opened while narrow, and after widening the preview beside the list shows that question

### Requirement: A question shows where it has been used

For each question, the browser SHALL show the tests that hold it, whether planned or already written, with each test's course and date, and how many there are. A test's date SHALL be the day its first sitting opens, or the day the test was assembled while it has no sitting. This SHALL be visible while choosing questions for a new test. A test that no longer holds the question SHALL no longer be listed. A deleted question's usage SHALL go with it.

#### Scenario: A question used twice

- **WHEN** a question appeared in tests for `4AHIF` on 2026-11-10 and for `4BHIF` on 2026-11-12
- **THEN** the browser shows both uses with course and date

#### Scenario: Removed from a planned test

- **WHEN** a teacher takes a question out of a test whose sitting has not opened yet
- **THEN** the browser no longer lists that test among the question's uses

### Requirement: All displayed questions are chosen at once

With a course chosen, or when choosing for a group of a test on paper, the question browser SHALL offer to add every question the list currently shows to the choice, and SHALL state how many that adds. It SHALL leave out retired questions, and free-text questions while the test is an online one. Questions chosen before SHALL stay chosen, and the added ones SHALL follow them in the order displayed. When every such question is already chosen, the browser SHALL offer to remove them from the choice instead. Without a course chosen, the browser SHALL offer neither.

#### Scenario: Repetition on one unit

- **WHEN** a teacher with a course chosen selects the category "(02) CDI" holding four questions and adds all displayed
- **THEN** these four questions are chosen, and creating the test makes a test with exactly those four

#### Scenario: A range gathered over several units

- **WHEN** a teacher adds all displayed questions of "(01) Basics" and then those of "(02) Object-Relational Mapping"
- **THEN** the questions of both units are chosen, those of "(01) Basics" first

#### Scenario: Filters narrow what is added

- **WHEN** the list is narrowed by a search to two of a category's four questions and the teacher adds all displayed
- **THEN** only those two are chosen

#### Scenario: Retired and free-text questions are left out

- **WHEN** the list shows three choice questions, one retired question and one free-text question while an online test is being assembled
- **THEN** the offer states three, and adding chooses only the three choice questions

#### Scenario: Taking them out again

- **WHEN** every question displayed is chosen and the teacher removes all displayed
- **THEN** none of them is chosen, and chosen questions of other categories stay chosen

#### Scenario: No course chosen

- **WHEN** a teacher browses the pool without a course
- **THEN** adding all displayed is not offered

### Requirement: The chosen questions can be shown on their own

While questions are being chosen, the browser SHALL offer a view of only the chosen questions, across all categories and regardless of search and type. It SHALL be offered as a switch between all questions and the chosen ones at the list, naming how many are chosen, and SHALL look different from the filters. A question SHALL be removable from the choice there. Choosing a category or searching SHALL leave the view.

#### Scenario: Looking over a range test

- **WHEN** a teacher has chosen questions from three categories and switches to the chosen ones
- **THEN** the list shows exactly the chosen questions of all three categories

#### Scenario: Back to a category

- **WHEN** the teacher chooses a category while only the chosen questions are shown
- **THEN** the list shows that category's questions, the switch stands on all questions, and the choice is unchanged

#### Scenario: The switch counts the choice

- **WHEN** a teacher with a course chosen chooses four questions
- **THEN** the switch at the list offers the chosen ones as four, and showing retired questions is offered as a filter apart from it

### Requirement: A question says when the chosen class had it

With a course chosen that the teacher may see, each question in the list that is in a test of any course of that class SHALL show that class and the latest date. Such a question SHALL remain choosable.

#### Scenario: Already given as a repetition

- **WHEN** a teacher with a course of 4BHIF chosen lists a category of which one question was in a 4BHIF test on 9 November 2026
- **THEN** that question's row names 4BHIF and this date, the others show no such note, and the question can still be chosen

#### Scenario: A class the teacher does not see

- **WHEN** a teacher requests the list for a course of a class they do not see
- **THEN** the request is refused as every other request for that course is

### Requirement: Questions are listed in the order of the category tree

The list SHALL show questions in the order in which the category tree shows their categories from top to bottom, a category's own questions before those of its subcategories, and within a category in its own order.

#### Scenario: Two topics with several units

- **WHEN** the topics "Quarkus" and "JPA" each hold the units "(01)" and "(02)" with questions, and a teacher lists all questions
- **THEN** both units of "Quarkus" are listed in order before the first question of "JPA"
