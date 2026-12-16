## ADDED Requirements

### Requirement: The unresolved references can be read

A read-only tool SHALL return what the References page shows (`corpus-references`): the ambiguous and the dead wiki links with the page each stands on and, for an ambiguous one, the paths it could mean; and, where the exam module is on, the stored handout paths that do not resolve, with what each belongs to and the paths proposed as corrections. It SHALL return only what the calling teacher would see on the page. It SHALL NOT change anything.

#### Scenario: After adding a file

- **WHEN** an LLM has written a page whose file name already existed and calls the tool once the instance has picked the file up
- **THEN** the answer lists every link that became ambiguous, with its page and both paths

#### Scenario: Nothing is unresolved

- **WHEN** every link and every stored path resolves
- **THEN** the answer says so with empty lists, and the call is not an error

#### Scenario: Without the exam module

- **WHEN** the tool is called on an instance whose exam module is off
- **THEN** the answer carries the wiki links only
