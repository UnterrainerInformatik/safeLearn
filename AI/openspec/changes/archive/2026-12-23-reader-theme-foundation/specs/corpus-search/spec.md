## ADDED Requirements

### Requirement: A result's text is shown without markup

The passage a result quotes SHALL be shown as the text a reader would read on the page: without the marks of headings, emphasis, code, links, embeds, comments, callouts and directives. It SHALL still be taken from the filtered content only, and it SHALL be shown as text, never interpreted as markup.

#### Scenario: A passage that crosses a heading

- **WHEN** the quoted passage of the source reads `…]] ## Caption This is a sample text… ## Tests for inline-permissions`
- **THEN** the result shows no `##` and no `]]`

#### Scenario: A passage with a tag in it

- **WHEN** the quoted passage holds the characters `<b>`
- **THEN** the result shows the characters `<b>` and nothing is set bold by them

### Requirement: The query is marked in a result

Where the query occurs in a result's name, in its quoted passage or in one of its headings, the occurrence SHALL be marked, without regard to case. The mark SHALL have a sign besides its colour.

#### Scenario: A hit in a passage

- **WHEN** a reader searches for `entitymanager` and a result quotes `replace the list by the EntityManager`
- **THEN** `EntityManager` is marked in that passage

### Requirement: Results stand in place of the tree

While a query of the minimum length stands in the search field, the results SHALL take the place of the navigation tree, and the tree SHALL NOT be pushed down below them. When the field is emptied, the tree SHALL stand as it stood before the query, opened and scrolled as it was. A result of a unit SHALL show the unit's position and its kind.

#### Scenario: Searching and clearing

- **WHEN** a reader who has scrolled the tree to the folder `JPA` searches for `Panache` and then empties the field
- **THEN** during the query no row of the tree is visible, and afterwards the tree shows the folder `JPA` where it was

#### Scenario: A unit among the results

- **WHEN** the page `(04) Queries (PRES)` in the folder `(04) JPA` is among the results
- **THEN** its result shows `4.04`, the name `Queries` and the kind `PRES`
