## MODIFIED Requirements

### Requirement: Teachers browse the pool by category with a preview

A teacher SHALL be able to browse the pool by its category tree, search question texts, narrow the shown questions to one type with a type selector, and open a preview showing the question in either language. The preview SHALL mark a choice question's correct answers and SHALL show a free-text question's model solution. The type selector SHALL be a switch that offers every type by the short mark the rows carry and all types together, SHALL default to all types, and SHALL combine with the search and the category chosen. Every question in the list SHALL show its type. Students SHALL have no access to the pool, its preview or its images outside a test they are writing.

Each question in the list SHALL take two lines: its name with its type and its marks on the first, the beginning of its text on one line on the second. Every mark SHALL explain itself when pointed at or focused. The list SHALL show a head for every category it shows questions of, naming the category's path and how many of its questions are shown, and the head SHALL stay in view while its questions scroll; a question's row SHALL NOT repeat the path. The search, the type selector, the filters, the number of questions shown, creating a question and importing questions SHALL stand in one line above the tree, the list and the preview.

At a window of 1440 × 900 px the list SHALL show at least ten questions, with and without a course chosen. Below a width of 1200 px the preview SHALL lie over the list instead of standing beside it, and SHALL be closable, returning the focus to the question it shows. The list SHALL span the whole width of its column in every browser, however short its questions. Every question SHALL have its own control that opens its preview at any width and never chooses it. Below 1200 px with a course chosen, a click anywhere else on the row, its name included, SHALL only choose it. When the window grows past 1200 px, the preview beside the list SHALL show the question clicked last; when it shrinks below, an open preview SHALL NOT lie over the list on its own.

#### Scenario: A student requests the pool

- **WHEN** a student requests the question browser or a question's preview
- **THEN** the request is refused

#### Scenario: Only free-text questions

- **WHEN** a teacher chooses the free-text mark in the type selector while the category "HTTP und REST" is chosen
- **THEN** the list shows only the free-text questions of "HTTP und REST" and its subcategories

#### Scenario: Previewing a free-text question

- **WHEN** a teacher previews a free-text question in English
- **THEN** the preview shows its English text and its English model solution, marked as the model solution, and no answers

#### Scenario: Ten questions at a glance

- **WHEN** a teacher opens the pool at 1440 × 900 px and the chosen category holds 22 questions
- **THEN** at least ten questions are visible in the list, each in two lines, under one head naming the category, with a course chosen and without

#### Scenario: The path across categories

- **WHEN** a teacher searches the whole pool without a chosen category and the matches lie in three categories
- **THEN** the list shows three heads, each with its category's path and the number of its matches, and no row shows a path

#### Scenario: The head follows the list

- **WHEN** a teacher scrolls the list of all categories into the questions of "Quarkus / (02) CDI"
- **THEN** the head of "Quarkus / (02) CDI" stands at the top of the list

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

For each question, the browser SHALL show the tests that hold it, whether planned or already written, with each test's course and date, and how many there are. A test's date SHALL be the day its first sitting opens, or the day the test was assembled while it has no sitting. This SHALL be visible while choosing questions for a new test. A test that no longer holds the question SHALL no longer be listed. A deleted question's usage SHALL go with it. In the list, a question that is in at least one test SHALL say in how many, and SHALL name the latest date when that number is pointed at; a question in no test SHALL say nothing about its use in the list.

#### Scenario: A question used twice

- **WHEN** a question appeared in tests for `4AHIF` on 2026-11-10 and for `4BHIF` on 2026-11-12
- **THEN** the browser shows both uses with course and date

#### Scenario: Removed from a planned test

- **WHEN** a teacher takes a question out of a test whose sitting has not opened yet
- **THEN** the browser no longer lists that test among the question's uses

#### Scenario: Used and unused questions in the list

- **WHEN** a category holds one question that is in three tests and one that is in none
- **THEN** the first one's row says three times, the second one's row says nothing about its use, and the list has no column for it

### Requirement: All displayed questions are chosen at once

With a course chosen, or when choosing for a group of a test on paper, the head of every category the list shows SHALL offer to add every question the list currently shows of that category to the choice, and SHALL state how many that adds. It SHALL leave out retired questions, and free-text questions while the test is an online one. Questions chosen before SHALL stay chosen, and the added ones SHALL follow them in the order displayed. When every such question of the category is already chosen, the head SHALL offer to remove them from the choice instead. Without a course chosen, the heads SHALL offer neither.

#### Scenario: Repetition on one unit

- **WHEN** a teacher with a course chosen selects the category "(02) CDI" holding four questions and adds all at its head
- **THEN** these four questions are chosen, and creating the test makes a test with exactly those four

#### Scenario: A range gathered over several units

- **WHEN** a teacher lists all categories and adds all at the head of "(01) Basics" and then at the head of "(02) Object-Relational Mapping"
- **THEN** the questions of both units are chosen, those of "(01) Basics" first, and no question of another category is

#### Scenario: Filters narrow what is added

- **WHEN** the list is narrowed by a search to two of a category's four questions and the teacher adds all at that category's head
- **THEN** only those two are chosen

#### Scenario: Retired and free-text questions are left out

- **WHEN** the list shows three choice questions, one retired question and one free-text question of one category while an online test is being assembled
- **THEN** the head's offer states three, and adding chooses only the three choice questions

#### Scenario: Taking them out again

- **WHEN** every question displayed of a category is chosen and the teacher removes all at its head
- **THEN** none of them is chosen, and chosen questions of other categories stay chosen

#### Scenario: No course chosen

- **WHEN** a teacher browses the pool without a course
- **THEN** the heads name their categories and offer no adding

### Requirement: The chosen questions can be shown on their own

While questions are being chosen, the browser SHALL offer a view of only the chosen questions, across all categories and regardless of search and type. It SHALL be offered as a switch between all questions and the chosen ones in the line of the test being assembled, naming how many are chosen, and SHALL look different from the filters. A question SHALL be removable from the choice there. Choosing a category or searching SHALL leave the view.

#### Scenario: Looking over a range test

- **WHEN** a teacher has chosen questions from three categories and switches to the chosen ones
- **THEN** the list shows exactly the chosen questions under the heads of those three categories

#### Scenario: Back to a category

- **WHEN** the teacher chooses a category while only the chosen questions are shown
- **THEN** the list shows that category's questions, the switch stands on all questions, and the choice is unchanged

#### Scenario: The switch counts the choice

- **WHEN** a teacher with a course chosen chooses four questions
- **THEN** the switch in the test's line offers the chosen ones as four, and showing retired questions is offered as a filter in the line of tools, apart from it

## ADDED Requirements

### Requirement: The test being assembled is the foot of the browser

With a course chosen, or when choosing for a group of a test on paper, the browser SHALL show one line at its foot that names what the choice is for and is in view at a window of 1440 × 900 px without scrolling the page, however long the list is. While no question is chosen, the line SHALL say how a question is chosen and SHALL NOT offer to create a test or to add to one. Once a question is chosen, the line SHALL offer the test's name, whether it is written online or on paper, creating it, and adding the choice to a test of the course that has not been written yet. When choosing for a group of a test on paper, the line SHALL instead offer to save the group and to cancel at all times. A refusal SHALL be shown in the line. Without a course chosen, the browser SHALL show no such line, and the list SHALL begin at the same place as with one.

#### Scenario: Nothing chosen yet

- **WHEN** a teacher opens the pool with a course chosen
- **THEN** the line at the foot names the course and says how to choose a question, and offers neither Create test nor Add

#### Scenario: The first question

- **WHEN** the teacher chooses one question
- **THEN** the line offers the name, online or on paper, Create test, and adding to an unwritten test of the course if there is one

#### Scenario: In view over a long list

- **WHEN** a teacher at 1440 × 900 px lists all categories of a pool with 500 questions and chooses one
- **THEN** Create test is visible without scrolling the page

#### Scenario: A group of a test on paper

- **WHEN** a teacher opens the browser to choose for group B of a test on paper that holds no question for it yet
- **THEN** the line names the group and the test and offers to save the group and to cancel

#### Scenario: No course

- **WHEN** a teacher opens the pool without a course
- **THEN** there is no line at the foot, and the first question of the list stands as high as it does with a course chosen
