## ADDED Requirements

### Requirement: The column tools create, change and read an exam column

The tool that creates a column SHALL also create an exam column of either kind, a determination exam or an exam on request, in a course of any category weights: the rule that refuses a kind whose category weighs 0 % SHALL NOT apply, since an exam belongs to no category. The call SHALL take, beside the kind, the date and an optional name, an optional mode (counts with or replaces) and an optional list of covered categories. Without them the column SHALL start as the sheet's does: covering every category and counting with. An exam column SHALL refuse a maximum. A list without any category, an unknown category or an unknown mode SHALL be refused with `400` naming the field, and nothing SHALL be created. The tool that changes a column's settings SHALL change an exam's mode and covered categories with the same rules; a column of any other kind SHALL refuse a mode or covered categories with `400`. The tools that check and enter results SHALL take, for a result in an exam column, an optional mode and an optional list of covered categories of that student's own, with the same refusals, and a way to take them away again; a result in a column of any other kind SHALL refuse them. The plan of a check SHALL show a result's own mode and categories before and after. Reading the gradebook SHALL answer, for an exam column, its kind, mode and covered categories, and for each of its results the mode and categories of its own where it has them, and an exam's results SHALL be checked and entered as grades from 1 to 5 like a presentation's.

#### Scenario: A determination exam by default

- **WHEN** the LLM creates a column of the kind determination exam with a date and the name `Feststellungsprüfung Huber`, in a course whose presentations weigh 0 %
- **THEN** the column is created, counts with, covers every category, and stands in the sheet's Exams group

#### Scenario: An oral exam that counts with the tests

- **WHEN** the LLM creates an exam on request covering manual tests alone
- **THEN** the gradebook answers the column with the mode counts with and that one category

#### Scenario: No category

- **WHEN** the LLM creates an exam column with an empty list of categories
- **THEN** the call is refused with `400` naming the categories, and no column is created

#### Scenario: A mode for a homework

- **WHEN** the LLM changes a homework column and names a mode
- **THEN** the call is refused with `400` naming the mode, and the column stays as it was

#### Scenario: Different categories per student

- **WHEN** the LLM enters, in one exam column, the grade 3 for student A covering manual tests and short tests and the grade 4 for student B covering short tests, participation and homework
- **THEN** the plan shows both with their categories, and after entering, each student's proposal follows the exam in those categories alone

#### Scenario: Entering an exam's grade

- **WHEN** the LLM checks and then enters the grade 3 for one student in an exam column
- **THEN** the plan shows that student's result before and after, and after entering, the student's proposal follows the exam
