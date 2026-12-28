## Context

See proposal.md for the motivation. The state the design starts from:

- `exam/grading.js` is pure: `bandMidpoint(grade, scale)` gives a grade's fraction, `categoryFractions(entries)` the mean of `value` weighted by the column's weight per category, `proposal` and `yearProposal` build on it.
- `exam/gradebook.js` turns stored rows into entries (`entryFromRow`). A grade result is stored with its `grade`; its `value` is recomputed from the scale on every read, the stored `value` is only what it was when typed.
- Every grade kind has a category of its own: `plusminus` → `participation`, `presentation` → `presentations`, `project` → `projects`. No category mixes grades with points or percent. An entry's `grade` field is the typed grade for these, and a grade computed from `value` for every other kind, so the field alone does not say which it is.
- `exam/paper-grades.js` `weightedResult` computes a test on paper as the weighted mean of `bandMidpoint` per question. Its result is an ordinary entry of the manual-test or short-test category.
- `winterContribution` uses `bandMidpoint` for an overridden winter semester.
- The `assessment` table checks `kind` against a fixed list (migration 014), so a new kind needs the table rebuilt. `entryCategory` maps each kind to exactly one category; the sheet groups columns by that category and offers a `+` only for a category weighted above 0 %.
- The sheet (`exam/client/gradebook.js`) already shows the grade in place of the field for `isPointsTest` columns: a `sl-exam-points-grade` span beside the field, and CSS (`css/exam.css`, `.sl-exam-points-cell`) that hides the field outside the marked row. A read-only sheet draws the grade as text with a `title`.

## Goals / Non-Goals

**Goals:**

- One curve from a mean grade to a fraction, used for a single grade, a category of grades and a test on paper alike, so that a category with one grade equals that grade's own fraction.
- Everything above the category keeps computing with fractions from 0 to 1: category weights, the proposal, the year grade.
- No stored result changes.
- An exam's reach is a list of targets with a mode, so the same record can later name competencies of a curriculum in place of categories.

**Non-Goals:**

- The student's own results page and a teacher's student record keep showing each result as they do. Only their numbers change.
- The overridden winter semester's fraction (`year-grade`) stays the band midpoint.
- No setting per course to choose between the old and the new rule.
- Nothing of a competency-based gradebook is built: no targets other than categories, no notice that an exam is due.
- An exam counts in the semester its date falls in. A determination exam over a whole year is entered in the summer semester and reaches the winter semester only through the teacher's override there.
- No rule for work that was not handed in. A missing homework stays a cell without a result until a teacher types one.

## Decisions

### D1 The curve is one pure function over the scale

`gradeFraction(grade, scale)` in `grading.js` takes any number from 1 to 5 and interpolates linearly between the points (1, 1), (1.5, t1), (2.5, t2), (3.5, t3), (4.5, t4), (5, t4 / 2), with `t1` to `t4` the thresholds as fractions. Between 1.5 and 4.5 a whole grade lies in the middle of two points, so it equals today's band midpoint; the 5 keeps today's value too. Only the 1 moves, from the middle of its band to 100 %.

Alternatives considered:

- Only the 1 counts 100 %, each grade still averaged as a fraction. Rejected: the kink at 1.5 makes a 1 weigh more than one grade step, so 1, 1 and 3 would be a 1, and a 5 would keep weighing 25 %.
- All fractions divided by the 1's midpoint. Rejected: a 2 lands just below the 1's threshold, and 1, 2, 2 becomes a 1.
- A fraction above 100 % for a 1. Rejected: it breaks the range every result is held in.
- 5.0 at 0 %, or the line from 3.5 to 4.5 continued to 5.0 (43.5 %). Rejected for the first version: the middle of the band keeps a single 5 where it is today, and the grade a category gets does not depend on the point, since everything from 4.5 down is a 5.

### D2 A mean ending in .5 needs no rule of its own

The curve puts 1.5, 2.5, 3.5 and 4.5 exactly on the thresholds, and `gradeFor` already gives the better grade there, comparing in basis points. The interpolation is computed so that these points come out exact: at a point the function returns the point's value, not a product that may land a hair below it. A unit test walks every multiset of up to five grades and checks the category's grade against the mean rounded half towards the better grade.

### D3 A category of grades is known by its name, not by its entries

`grading.js` exports the set of categories whose entries are grades (`participation`, `presentations`, `projects`), derived from the kinds in `entryCategory`. `categoryFractions(entries, scale)` sums `weight × typedGrade` for these and applies the curve to the quotient; for every other category it stays as it is. `entryFromRow` adds the typed grade to the entry under a name of its own (`typed`), since `grade` is also filled for results in points. An entry of such a category without a typed grade cannot exist after migration 019; should one appear, the category falls back to the mean of the values, so nothing is dropped silently.

`count` and the filter for a total weight of 0 stay as they are. `proposal` passes the scale down, which it already holds.

Alternative considered: deciding per category by whether every entry carries a typed grade. Rejected: one stray row would silently switch a whole category's rule.

### D4 A grade result's own value is the curve at its grade

`normalizeResult` and `entryFromRow` call `gradeFraction(grade, scale)` in place of `bandMidpoint`. A single entry's `value`, as the student's results and the MCP tools show it, is then what the category would be with that entry alone. With several entries the category is not the mean of the values shown. That is accepted, since the sheet shows grades.

### D5 A test on paper uses the curve on its questions' mean grade

`weightedResult` sums `weight × grade`, divides by the total weight and applies the curve. The factor A:B, the rule for an incomplete row and everything after it stay. The correction table's note and the documentation say so.

### D6 `bandMidpoint` stays for the override

`winterContribution` keeps `bandMidpoint`. An override is one grade that stands for a whole semester of mixed results; the middle of its band is the neutral reading, and 100 % for an overridden 1 would lift the year grade more than the semester it replaces could have. `bandMidpoint` has no other caller left.

### D7 The grade display follows the column's way of typing, not its kind and maximum

`isPointsTest` becomes a check for every column a teacher types points or percent into: `test`, `shorttest` or `homework`, not on paper, not read-only, with or without a maximum. The cell markup and the CSS stay; the class names keep their `points` prefix. The hover text names the points and the percentage for a column with a maximum and the percentage alone for one without; a percent column's field keeps showing the percentage entered, not the one a factor A:B raised it to.

### D8 The switch lives in the column's dialog and in the page's memory

The dialog of such a column gets a switch "show the typed values". The sheet keeps the ids of the switched columns in a set on the page object, which survives a change of the semester shown and a redraw and ends with the page. A switched column's cells carry a class that the CSS rule for the marked row also matches, so the field and the grade beside it appear without another code path. The header cell gets a small mark with an accessible name.

Alternatives considered:

- A control in the header cell. Rejected: the whole header cell is the button that opens the dialog, and its width must not follow controls (`gradebook-sheet`, the compact header).
- Storing the switch per teacher. Rejected: it was asked for as a temporary view.
- A switch for the whole sheet. Rejected: it was asked for per column.

A read-only sheet has no dialog and so no switch; its values stay on hover.

### D9 Two kinds, one mechanism

The kinds are `determinationexam` (Feststellungsprüfung) and `requestexam` (Wunschprüfung; an oral exam is one with that name). They differ in their label, nothing else; both start as counting with every category, since LBVO § 21 Abs. 7 has the year's assessed results go into the grade set after a determination exam. Both join `gradeKinds`, so typing, validation, the field and `check_results` are a presentation's. Neither joins `releaseKinds`. `entryCategory` gets no key for them: like a project's mark they have no category of their own, and unlike it they reach categories through D11.

Alternative considered: one kind `exam` with a free label. Rejected: the two were asked for as two kinds, and the kind carries the legal name a teacher looks for and can take a default of its own later.

### D10 Mode and covered categories are stored beside the column

Migration 061 rebuilds `assessment` with the two kinds in its check and a nullable `exam_mode` (`counts` or `replaces`, set exactly for the exam kinds), and adds `assessment_cover(assessment_id, category)`, one row per covered category, deleted with its column. A new column gets all seven rows. A result's own reach lives beside the result in the same shape: a nullable `exam_mode` on the result's row and `result_cover(result_id, category)`. Both empty means the result follows its column; a result with its own carries the full list, so reading it never mixes the two. Deleting a result deletes its cover. The list is stored in full and not as "all", so a later change of what "all" means does not move old exams; a category the course does not use is kept in the list and ignored when counting. A later competency model adds its own targets beside this table or as a second target column; the gradebook reads "the targets of this exam" in one place (`examCover`).

Alternative considered: a JSON column on `assessment`. Rejected: every other list in the module is a table, and a table can be joined when reading a course's entries.

### D11 The proposal applies exams after the categories are gathered

`entryFromRow` gives an exam's entry `category: null`, its typed grade, and `exam: { mode, covers, own }` - the result's own mode and list where it has them, else its column's, resolved in `gradebook.js` so that `grading.js` sees one reach per entry. `proposal` splits the semester's entries into ordinary ones and exams and hands both to `categoryFractions(entries, scale, exams, used)`, `used` being the categories weighted above 0 %:

1. For each used category, the exams covering it are split by mode.
2. With at least one replacing exam of a weight above 0, the category is the curve at the weighted mean of those exams' grades, and nothing else is read.
3. Otherwise each counting exam is added as one more entry: its typed grade in a category of grades, the curve at its grade as `value` elsewhere, with its column's weight.

`grading.js` stays pure; the database is read only in `gradebook.js`. Each category of the answer says by which exams it was replaced (`replacedBy`, the column ids), which the student's record shows.

Alternative considered: expanding an exam into one synthetic entry per covered category before `categoryFractions`. Rejected: replacing cannot be expressed as an entry, and synthetic entries would show up in the lists of results.

### D12 The exams' group is a group without a category

The sheet's groups come from the category order; the client appends a group `exams` that is not a category, has no weight in its heading and has its `+` on every editable sheet. Its `+` opens the column dialog with a choice of the two kinds, the mode and the boxes of the used categories. On the server, the check that refuses a kind whose category weighs 0 % skips the exam kinds.

### D13 A result's own reach is set in the cell's popover

The popover that holds a cell's note already opens at the focused cell and saves as it changes; an exam's cell adds the mode and the category boxes to it, and a button back to the column's. No second popover and no dialog per student. Saving goes through the result's own route with the grade, so a reach cannot exist without a result.

Alternatives considered:

- One exam column per student. Rejected: it is what the sheet forces today's teacher into for anything per student, and a class with five exams would grow five columns.
- The reach only per result, without a column default. Rejected: the common case is one reach for everyone, and typing a grade must stay one keystroke.

## Risks / Trade-offs

- An exam on request that counts with every category weighs differently in each: against ten homeworks it is one of eleven, against one test it is half → that is the meaning of "one more entry"; the dialog's boxes let the teacher narrow it, and the header's hover says what the exam covers.
- A replacing exam silently outvotes a whole semester for one student → the student's record names the exam at every replaced category, and the entries stay listed.

- Proposals of the running year move the first time they are read, up and down → the documentation states the rule with the worked numbers; the unit test of D2 pins the result to the rounded mean grade, which a teacher can check by hand.
- A 5 weighs one grade step where it weighed far more: 3 and 5 is a 4, 2 and 5 a 3 → this is the intended result, named in the proposal and in the documentation.
- The category is not the mean of the entry values a student sees (D4) → the student's page shows grades per result and the category's own fraction; the documentation explains that a category of grades averages grades.
- Floating-point noise at a threshold could turn a .5 mean into the worse grade → D2.
- A homework column is wider in the marked row than outside it, as test columns already are → no new behaviour, measured in the browser checks in Chromium and Firefox.

## Migration Plan

Migration 061 rebuilds `assessment` and adds `assessment_cover`; it changes no existing row. The new rule takes effect with the deploy. A rollback of the code restores the old numbers, since no stored result depends on the rule; exam columns created meanwhile would have to be deleted first, as older code does not know their kinds. secureLectures takes it with the next merge of upstream.
