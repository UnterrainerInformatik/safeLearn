## MODIFIED Requirements

### Requirement: The accept link fills REPO_LINK

The accept link SHALL be the platform's link for students to accept the assignment. For Classroom 50 it SHALL be `https://classroom50.org/<org>/<classroom>/assignments/<slug>/accept`, followed by `?k=<secret>` when the classroom has a secret. While a column has a created or out-of-date assignment, the module SHALL fill the variable `REPO_LINK` with the accept link in the handouts of its offline test or project and in the handout of its homework (`homework-handout`). For a project with one assignment per group, each handout's `REPO_LINK` SHALL be the link of that handout's own assignment, in its preview, its print and the page served to its group. `REPO_LINK` SHALL be shown read-only beside `CLASS`. It SHALL count as filled, for each handout whose assignment has such a link, for printing, for starting, and for serving a homework's handout. A value the teacher set for `REPO_LINK` before SHALL be kept and SHALL be used again for every handout without such an assignment. Every place that shows the link SHALL offer to copy it.

#### Scenario: Printing a handout with the link

- **WHEN** a project's handout contains `Repository: %%var REPO_LINK%%` and the project's assignment `web-shop` was created in `2627-WMC` / `4ahif`, a classroom without secret
- **THEN** the printed handout shows `Repository: https://classroom50.org/2627-WMC/4ahif/assignments/web-shop/accept` as a link, and the project page shows `REPO_LINK` without a field to change it

#### Scenario: A failed creation

- **WHEN** the project's assignment failed and the teacher had set `REPO_LINK` by hand before
- **THEN** the handout shows the teacher's value, and the project page shows the field again

#### Scenario: One link per group

- **WHEN** the project "Web Shop" has one assignment per group, and a student of group 3 opens their handout containing `%%var REPO_LINK%%`
- **THEN** the handout shows group 3's accept link and no other group's

#### Scenario: One group's assignment failed

- **WHEN** group 2's assignment failed, the teacher set no `REPO_LINK`, and the teacher presses start
- **THEN** the project does not start, and the refusal names handout 2's `REPO_LINK`

#### Scenario: A homework's handout

- **WHEN** the homework "HÜ 4" has the assignment `hue-4` and its visible handout contains `%%var REPO_LINK%%`
- **THEN** a student of the course opening the handout sees the accept link of `hue-4`, and the dialog shows `REPO_LINK` without a field to change it

#### Scenario: A homework without an assignment

- **WHEN** a homework's handout contains `%%var REPO_LINK%%`, the homework has no assignment and the teacher set no value
- **THEN** the dialog names `REPO_LINK` in red, and the handout is served to no student until the teacher sets it or the assignment is created

### Requirement: Only teachers of the course act on assignments

Binding a course, creating an assignment, retrying and reading an assignment's state, slug and link SHALL be allowed only to a session acting as a teacher of the course, and SHALL be refused to students and to a teacher in student view. The accept link SHALL reach a student only through the handout of a served offline test, running project or visible homework, and through the homework section of `/exam/my`.

#### Scenario: A student asks for the link

- **WHEN** a student requests the route that shows a homework's assignment
- **THEN** the request is refused without revealing the slug or the link
