## ADDED Requirements

### Requirement: Due elements are read and written over MCP

`get_lesson_plan` SHALL give a due element as an entry with `dueOf` (the HW page's path) and its title, and without `path` as a page. `set_lesson_plan` SHALL accept an entry `{ dueOf: <path> }` and `edit_lesson_plan` an `add` operation with `dueOf`, both under the rules of `lesson-forecast` (a later lesson of the same semester than the planned homework, at most one per page), refused at the entry or operation with nothing stored. `get_lesson_log` SHALL give a shown due element as `{ dueOf, title, dueDate }` among a lesson's lesson plan entries, and a planned homework's `dueDate` from its due element. The descriptions SHALL say that a due element sets the due date of the homework taken over, and that the date then follows that lesson until set by hand.

#### Scenario: Set with the whole lesson plan

- **WHEN** Claude writes `WMC 4` with `{ path: "…/First Backend 3 - Queries (HW).md" }` in lesson 39 and `{ dueOf: "…/First Backend 3 - Queries (HW).md" }` in lesson 45
- **THEN** `get_lesson_plan` shows the due element in lesson 45, and `get_lesson_log` gives the planned homework the date of the lesson lesson 45 falls on

#### Scenario: A due element without its homework

- **WHEN** `edit_lesson_plan` adds `{ dueOf: "…/CDI 1 (HW).md" }` to a lesson plan without that page
- **THEN** it is refused at that operation, and nothing changes

### Requirement: The lesson log names columns a planned homework may belong to

`get_lesson_log` SHALL give each planned homework `candidates`: the course's homework columns without a handout whose name matches the page's title (ignoring case, spaces and punctuation), each `{ columnId, name, dueDate }`, an empty list when none matches. The description SHALL say that such a column is given the page as its handout with `update_column`'s `handout`, after which the planned homework is no longer shown.

#### Scenario: CDI 1

- **WHEN** 4BHIF's lesson log shows the planned homework of `CDI 1 (HW)` and the course has the homework column `CDI 1` without a handout
- **THEN** that planned homework carries `candidates: [{ columnId, name: "CDI 1", dueDate }]`
