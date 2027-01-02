# Use cases: curriculum and planning

Who does what with the curriculum, from the regulation down to a held lesson.
Written from the actors' side (Gerald, 2027-01-01) and checked against what the
instance does today. The planning UI is judged from here: a page is right when
the use cases that pass through it are short and obvious.

Each use case says what the actor wants, where it is done today, and what is
missing. `Today` was read from the specs and the code on 2027-01-01, with
`class-curriculum` applied and not yet archived.

- [Frame: regulation, school, subject](01-frame.md) — UC-F1 to UC-F3
- [A teacher's year (happy path)](02-teacher-year.md) — UC-T1 to UC-T6
- [A teacher takes a class over](03-teacher-takeover.md) — UC-O1 to UC-O4
- [Students](04-students.md) — UC-S1 to UC-S3
- [More cases](05-more-cases.md) — UC-M1 to UC-M6: a line changes, team teaching, parallel classes, a substitute, a GK not covered, a moved prerequisite
- [Gaps and open questions](gaps.md)

## Words

| German (as spoken) | Short | In code and specs |
|---|---|---|
| Gesetzliche Kompetenz | GK | legal competence |
| Kernkompetenz | KK | competence |
| Verordnung | | regulation (`regulations`), named by its starting years ("Klassen mit Start ab 2028") |
| Stundentafel | | table of lessons (of a study programme) |
| Block | | block (of a curriculum) |
| Lehrplan eines Fachs | | curriculum |
| Schulart (Informatik, ...) | | study programme |
| Lehrplan-Board | | board (`class-curriculum`) |
| Stoffplanung / Jahresraster | | lesson plan (`lesson-forecast`) |
| Klassenbuch-Raster | | lesson log (`lesson-plan`) |
| Vorlage | | line (`curriculum-lines`); a class's own copy is its "eigene Planung" |

## Actors

| Actor | Short | What they answer for | Role in the instance today |
|---|---|---|---|
| Admin | | the instance: years, classes, rights | `admin` |
| Direktor / Abteilungsvorstand | AV | the regulation in the school: GKs, what the school teaches when, across subjects | `admin`: the AV is an admin |
| Fachvorstand (WMC, POSE, ...) | FV | one subject: its KKs per GK and the semester each is taught in | none of their own: for now every `teacher` is to be able to do the FV's work |
| Lehrkraft, experienced or new | LK | their subject in their classes: order, blocks, material, lessons, assessment | `teacher` |
| Schülerinnen und Schüler | SUS | read the matter, what is planned and due, and where they stand | `student` |

The instance knows three roles. Decided by Gerald (2027-01-01): the AV is an
admin, and for now every teacher may do what the FV does. The use cases keep
naming AV and FV all the same, so that the actors stand here for the day they
become roles. Where a use case says FV, read "any teacher" for the rights of
today. The school's standard stays the admin's (`class-curriculum`, 2026-12-31,
confirmed 2027-01-01): the FV's plan is a template, and the FV's blocks are
blocks of the subject that stand in no standard until somebody places them.
All decisions are collected in `gaps.md`.

## Layers

What exists today (`curriculum-lines`, 2027-01-01):

1. **Regulation**: the GKs of a subject with grade, semester, subject matter and source. Admin (AV). A subject holds one or more, each from a starting year on, and a programme one or more tables of lessons (`two-regulations`, 2027-01-02): a class is told those of the year it started in.
2. **School**: blocks with their grade and semester, prerequisites between blocks, and no KKs. Admin (AV). Beside the standard a subject holds **offered blocks** (`subject-blocks`): blocks every teacher adds for everybody, which nobody teaches until a line or a class takes them.
3. **Line** ("Vorlage"): per subject, named, owned by one or several teachers, copied freely. It holds where it places a block when that is not where the school does, its KKs, which KKs each block covers, and the ticks on pages and online tests. It belongs to one regulation of its subject. One line per subject and regulation is the default line (set by an admin): the FV's plan is that one. It also holds which offered blocks it takes, and where, and which blocks of the standard it leaves out (`subject-blocks`).
4. **Class**: a class over its years follows a line per subject - the one chosen for it, else the default line. Its first change of its own cuts it loose: it then holds a copy ("eigene Planung seit ..., kopiert von ...") and later changes of the line no longer reach it. The way back to a line says what is lost first. The teacher of the subject in that class.

Below the layers, per subject and grade: lesson plans (several per curriculum,
every teacher), and per course and school year: the lesson log and the gradebook.

## The model in one sentence (Gerald, 2027-01-01)

A **block** is a topic that a teacher uses, possibly school-wide, to cover KKs,
which in turn cover GKs. The **KKs belong to the teacher** who uses them to
cover the GKs, and who decides with them how hard or easy a subject is.

    GK (the law)  <- covered by -  KK (the teacher's)  <- covered by -  block (a topic, shared)  <- holds -  pages (offers)

Where the instance differs today:

- **Done with `curriculum-lines`:** KKs belong to a line and its owners, the school's standard holds none, and a block says in a line which KKs it covers; a tick on a page is accepted only for what its block covers.
- **Done with `subject-blocks`:** a block can stand outside the school's standard as an offer; a line or a class takes offers and leaves blocks of the standard out, and a KK that no used block covers is told as missing.
- **Done with `legal-competence-floor`:** the plan's side of the chain is checked. A line and a class's own planning are held to "at least one KK per GK, and a used block covers one of them"; the page Coverage lists what is below that floor over all subjects of a programme, the first page and the board count it, and nothing is refused. The first page still tells a single KK no block covers and a KK only unused blocks cover, and the gradebook the coverage per GK.
- **Done with `coverage-forecast`:** the class's side of the chain is checked ahead. For every class of the current year it is told per GK whether it is covered, still to assess or not taught any more, and why, on Coverage, on the class's board and in the lesson log (UC-M5). Whether another subject covers the GK is not part of it.

Decided with it (2027-01-01): the link from a block to a KK lives in the
teacher's line; the school's standard holds GKs and blocks and no KKs, the FV's
template being the proposal everybody starts from; a line needs at least one KK
per GK; and what a class has covered is told per GK, which is where two lines
meet. All decisions and what is still open are in `gaps.md`.

## Pages the use cases pass through

| Page | Address | Holds |
|---|---|---|
| Board | `/exam/programmes/<id>` (with `?line=<id>` a line), `/exam/classes/<id>/curriculum` | all subjects over ten semesters; the school, a line or one class; moving blocks, KKs and what a block covers, the line a class follows, prerequisites, key date |
| Coverage | `/exam/programmes/<id>/coverage` | read-only: per subject the lines a class follows, the classes planned for themselves and, folded, the lines no class follows, each with its GKs without a KK and its GKs no used block covers |
| Curriculum, first page | `/exam/curricula/<id>` | one subject over its grades: GKs, the KKs of the line chosen in the band, where the school teaches them, blocks by title; lines are created, copied and named here |
| Curriculum, a grade | `/exam/curricula/<id>/grades/<n>` | blocks with their items, what each block covers in the line shown, ticks of KKs on pages, lesson plans of the grade |
| Lesson plan | from the grade's page | the expected year as a row of lessons |
| Lesson log | from the course | the dated lessons of one course, what was held |
| Gradebook | from the course | columns, what each assesses, who is missing what |

A teacher's happy path crosses five of these seven; Coverage is the AV's and the FV's check, not a step of that path. That is the first thing the
UI has to get a grip on.
