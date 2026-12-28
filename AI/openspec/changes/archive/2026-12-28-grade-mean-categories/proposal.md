## Why

A typed grade counts as the middle of its band, so a 1 is worth 94 % on the scale 88/75/63/50 and no grade can ever reach 100 %. A student whose other results lie above 94 % is pulled down by a "Sehr gut" in participation, while a classmate without any participation grade keeps the higher value, because an empty category is left out. The same holds for presentations, projects and tests on paper graded per question. The 5 has the opposite flaw: at 25 % it weighs far more than one grade step, so a 3 and a 5 give a 5.

Two kinds of result have no place in the sheet at all: a determination exam (Feststellungsprüfung, for a student who cannot be assessed otherwise) and an exam on request (Wunschprüfung, often an oral exam). Neither belongs to one category with a fixed weight. Such an exam can stand in for whole categories, up to being the only thing a student's grade is made of.

## What Changes

- **BREAKING** A category that holds only grades (participation, presentations, projects) is computed from the mean of its grades, weighted by the columns' weights. That mean grade is turned into a fraction on a curve through the scale: 1.0 is 100 %, 1.5 the threshold of the 1, 2.5 the threshold of the 2, 3.5 of the 3, 4.5 of the 4, and 5.0 the middle of the 5's band, linear in between. The category's grade is therefore the rounded mean grade, x.5 giving the better grade as every threshold does.
- **BREAKING** A test on paper graded per question is computed the same way: the mean of the question grades weighted by the questions' weights, on the same curve. All ones are 100 %.
- A single grade's own fraction is the curve at that grade: a 1 counts 100 %, a 2, 3 and 4 the middle of their bands as before, a 5 the middle of its band as before.
- Existing proposals move with the change, up and down, the first time they are read. No stored result changes: grades are stored as grades and their fractions are computed on every read. The only migration is the one that admits the two new kinds of column.
- An overridden winter semester keeps counting as the middle of its grade's band in the year grade.
- Every column of the sheet whose results are typed as points or percent (manual tests, short tests, homework) shows the grade by default, the typed value in the marked row and on hover. Today only tests and short tests with a maximum do.
- A column can be switched to show its typed values in every row. The switch is per column, is not stored and ends with the page.
- Typing stays as it is: points, percent or a grade, by the column's kind. A homework that was not handed in stays a cell without a result: it shows no grade and counts nowhere.
- Two new kinds of column, a determination exam and an exam on request, can be added to every course at any time, whatever its category weights. Each takes a grade from 1 to 5 per student and stands in a group of its own in the sheet.
- An exam column carries a list of the categories it covers and one of two modes. **Counts with**: the grade is one more entry in each covered category. **Replaces**: for a student with a grade in it, each covered category is the exam's grade, and the student's other entries there stay visible but do not count. A new exam column of either kind covers every category and counts with: the results of the year so far stay part of the grade (LBVO § 21 Abs. 7), and replacing is a choice the teacher makes.
- What an exam covers can differ per student: the column's list and mode are what each of its results starts with, and a single student's result can carry a list and a mode of its own, so one exam can stand for the categories 1 and 2 for one student and 2, 4 and 5 for another.
- An exam only touches students who have a grade in it. A student whose only result of a semester is an exam has that grade as the proposal.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `gradebook`: the fraction of a grade result, how a category of grades is computed, the wording of what follows the course's scale, and how an exam column counts in the categories it covers.
- `gradebook-sheet`: which columns show the grade in place of the typed value, the switch per column, what a participation result recorded before grades counts as, and the group of exam columns with their dialog.
- `mcp-gradebook-tools`: creating, changing and reading an exam column.
- `offline-test-questions`: the result of a test on paper graded per question.

## Impact

- `exam/grading.js` (the curve, the category fractions), `exam/gradebook.js` (entries carry their typed grade into the proposal, the fraction of a grade result), `exam/paper-grades.js` (the result of a test on paper).
- A migration that admits the two kinds of column and stores an exam's mode and covered categories; `exam/gradebook.js` and `exam/grading.js` for how they count; `exam/mcp-tools/gradebook.js` for the column tools.
- `exam/client/gradebook.js` and its styles (the grade in every typed column, the switch per column, the exams' group and dialog), `i18n/en.json` and `i18n/de.json`.
- Every value the proposal feeds: the sheet, a student's record, the student's own results, the evaluation, the year grade, and the answers of the MCP gradebook tools. Their shape stays, their numbers change.
- `docs-exam-module.md`, and the skills' texts where they explain how a grade counts.
- Downstream: secureLectures takes the change with the next merge, and its running year's proposals move at once.
