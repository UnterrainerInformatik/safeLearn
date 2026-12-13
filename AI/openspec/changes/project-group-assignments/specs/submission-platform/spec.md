## MODIFIED Requirements

### Requirement: Creating a project, offline test or homework creates its assignment

In a bound course, the creation dialog of a project, an offline test and a homework SHALL offer to create the assignment on the platform, ticked by default, with an optional template repository written `<owner>/<repo>`. For a project on a platform with the teams capability, the dialog SHALL also offer the kind of assignment (`submission-groups`), individual by default. When ticked, the server SHALL create the assignment right after the column. An individual assignment SHALL be individual, visible to students by its link only and not listed, with the column's name as its display name, the column's date at 23:59 in the instance's time zone as its due date, and the template if one was given. A template SHALL be refused unless it exists and is marked as a template repository. A column created without an assignment, or in a course bound later, SHALL offer a button to create it on the column's dialog and on the test's or project's page. A column SHALL have at most one assignment, except a project with one assignment per group, which SHALL have at most one per handout.

#### Scenario: A project with an assignment

- **WHEN** a teacher creates the project "Web Shop" dated 2027-01-20 in a course bound to `2627-WMC` / `4ahif`, leaving the option ticked and the kind individual
- **THEN** the classroom `4ahif` in `2627-WMC` has an assignment named "Web Shop" due 2027-01-20 23:59, not listed for students, and the project page shows its accept link

#### Scenario: Created later

- **WHEN** a homework was created before its course was bound, and the teacher presses "Create assignment" in the homework's dialog
- **THEN** the assignment is created as on creation, and the dialog shows its link

#### Scenario: Not a template

- **WHEN** the teacher names `htl-leonding/webshop-start` as template and that repository is not marked as a template
- **THEN** the column is created without an assignment, and the dialog shows that the template was refused and why

### Requirement: The accept link fills REPO_LINK

The accept link SHALL be the platform's link for students to accept the assignment. For Classroom 50 it SHALL be `https://classroom50.org/<org>/<classroom>/assignments/<slug>/accept`, followed by `?k=<secret>` when the classroom has a secret. While a column has a created or out-of-date assignment, the variable `REPO_LINK` in the handouts of its offline test or project SHALL be filled by the module with the accept link. For a project with one assignment per group, each handout's `REPO_LINK` SHALL be the link of that handout's own assignment, in its preview, its print and the page served to its group. `REPO_LINK` SHALL be shown read-only beside `CLASS`, and SHALL count as filled for printing and for starting for each handout whose assignment has such a link. A value the teacher set for `REPO_LINK` before SHALL be kept and SHALL be used again for every handout without such an assignment. Every place that shows the link SHALL offer to copy it.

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
