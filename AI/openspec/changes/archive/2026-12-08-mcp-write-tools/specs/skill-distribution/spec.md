## MODIFIED Requirements

### Requirement: Core skills ship with safeLearn, extensions with the instance

The instance SHALL offer two sets of skills: core skills, which ship with the application version and target safeLearn itself (presentations, online and offline tests, question import, exercises, handouts, translation, the import of student photos from WebUntis), and instance extensions, read from a skills folder the deployment mounts read-only, apart from the corpus so that no skill is ever rendered as a page. An extension SHALL NOT replace a core skill of the same name; such a name SHALL be skipped and named in the start-up log. An instance without the folder SHALL offer the core skills alone.

#### Scenario: secureLectures

- **WHEN** a teacher connects to htl.dev
- **THEN** the skills list holds the core skills and secureLectures' extensions, each marked with its set

#### Scenario: A colliding extension

- **WHEN** the extensions folder holds a skill named like a core skill
- **THEN** the core skill is offered and the extension is skipped with a log line

#### Scenario: The photo import skill

- **WHEN** any instance lists its skills
- **THEN** the core skills include `import-student-photos`
