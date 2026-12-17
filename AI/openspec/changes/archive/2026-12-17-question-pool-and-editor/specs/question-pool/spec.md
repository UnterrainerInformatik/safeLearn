## MODIFIED Requirements

### Requirement: Teachers browse the pool by category with a preview

A teacher SHALL be able to browse the pool by its category tree, search question texts, narrow the shown questions to one type with a type selector, and open a preview showing the question in either language. The preview SHALL mark a choice question's correct answers and SHALL show a free-text question's model solution. The type selector SHALL offer every type and all types together, SHALL default to all types, and SHALL combine with the search and the category chosen. Every question in the list SHALL show its type. Students SHALL have no access to the pool, its preview or its images outside a test they are writing.

Each question in the list SHALL take two lines: its name with its type and its marks on the first, the beginning of its text on one line on the second. Every mark SHALL explain itself when pointed at or focused. The list SHALL show a question's category path only while no category is chosen. At a window of 1440 × 900 px without a course chosen, the list SHALL show at least ten questions. Below a width of 1200 px the preview SHALL lie over the list instead of standing beside it, and SHALL be closable, returning the focus to the question it shows.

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
