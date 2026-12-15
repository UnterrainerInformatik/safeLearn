## ADDED Requirements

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

While questions are being chosen, the browser SHALL offer a view of only the chosen questions, across all categories and regardless of search and type. A question SHALL be removable from the choice there. Choosing a category or searching SHALL leave the view.

#### Scenario: Looking over a range test

- **WHEN** a teacher has chosen questions from three categories and switches to the chosen ones
- **THEN** the list shows exactly the chosen questions of all three categories

#### Scenario: Back to a category

- **WHEN** the teacher chooses a category while only the chosen questions are shown
- **THEN** the list shows that category's questions, and the choice is unchanged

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
