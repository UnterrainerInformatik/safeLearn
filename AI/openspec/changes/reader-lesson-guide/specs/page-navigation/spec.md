## ADDED Requirements

### Requirement: The sidebar has a lesson log view and a tree view

For a reader with a course that has a plan (`reader-lesson-guide`) the sidebar SHALL offer two views below the search field, "Lesson log" and "All pages", and a switch that says which one is shown. "All pages" SHALL be the navigation tree with the thumb index, unchanged. The search field SHALL stand above both and SHALL search the whole corpus in either view. The view last chosen SHALL be remembered with the reader's other preferences; a reader who has chosen none SHALL start in the lesson log view. The view SHALL be the right one when the page is first shown, without the other view showing first. At 1024 px and below both views SHALL stand in the drawer.

#### Scenario: A student's first page

- **WHEN** a student with a course that has a plan opens a corpus page for the first time
- **THEN** the sidebar shows the lesson log view and the switch marks "Lesson log"

#### Scenario: Switching and coming back

- **WHEN** that student chooses "All pages" and opens another page
- **THEN** the sidebar shows the tree, opened at that page

#### Scenario: Searching from the lesson log view

- **WHEN** the student searches for `Panache` in the lesson log view
- **THEN** the results name pages of the whole corpus, and emptying the field shows the lesson log view again

### Requirement: A page offers the page before and the page after

Every corpus page SHALL offer, at its end, the page before and the page after it, each with its number where it has one, its name and its kind. For a page that the chosen course's plan names, these SHALL follow the plan (`reader-lesson-guide`). For every other page they SHALL be its neighbours among the pages of its folder that the reader may see, in the order the navigation tree shows them, and the offer SHALL name the folder; the first page of a folder SHALL offer no page before and the last no page after. At 640 px and below the two SHALL stand one below the other.

#### Scenario: A page in the middle of a folder

- **WHEN** an anonymous reader opens `(04) Queries (PRES)` in `(04) JPA`, whose tree row before it is `(03) Transactions (PRES)` and after it `(05) Active Record vs Repository Pattern (TECH)`
- **THEN** the end of the page offers these two, and says they follow the folder `JPA`

#### Scenario: A neighbour the reader may not see

- **WHEN** the page after it in the folder is hidden from the reader
- **THEN** the offer names the next page the reader may see

#### Scenario: The last page of a folder

- **WHEN** a reader opens the last page of a folder
- **THEN** the end of the page offers a page before and none after
