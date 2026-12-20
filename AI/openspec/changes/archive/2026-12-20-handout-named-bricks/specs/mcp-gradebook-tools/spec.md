## ADDED Requirements

### Requirement: The column tools let a homework's or project's name follow its handout

The tools that create a column and change a column's settings SHALL apply the sheet's rule for names that follow a handout (`gradebook-sheet`): a homework or project created without a name, or changed with an empty name, SHALL follow its handout, and a name given SHALL stop it following. The tools that set a homework's handout and a project's handouts SHALL rename a column that follows. Every homework and project column the tools return, the gradebook read included, SHALL say whether its name follows the handout. The tools' descriptions SHALL say so.

#### Scenario: Creating a homework without a name

- **WHEN** the LLM creates a homework column without a name and then sets its handout to `(01) CDI 1 (EXE).md`
- **THEN** the gradebook read lists the column as `CDI 1` with its name following the handout

#### Scenario: Naming it

- **WHEN** the LLM changes that column's name to `HÜ 1`
- **THEN** the column is `HÜ 1` and no longer follows the handout
