---
name: curriculum-competences
description: Enter the competences of the Austrian federal Lehrplan (HTL Informatik, Anlage 1.10, subjects POSE and WMC) into a safeLearn curriculum as legal competences, word for word, split them into competences with the teacher and propose which pages carry them. Use this whenever the user says "Kompetenzen eintragen", "Kompetenzen aus dem Lehrplan", "Bildungs- und Lehraufgabe", wants the competences of WMC 4, POSE 3 or another year in a curriculum, or asks which pages, tests or homework cover which competence.
---

# Competences of the Lehrplan

> `<this skill's folder>` is the folder this `SKILL.md` lies in (installed: `~/.claude/skills/curriculum-competences/`). Used as an
> MCP prompt without installing, read a file of this skill as the resource `skill://instance/curriculum-competences/<path>`.

The text is `<this skill's folder>/anlage-1.10-pose-wmc.txt`: the subjects *Programmieren und Software Engineering* (POSE) and
*Webprogrammierung und Mobile Computing* (WMC) of the Lehrplan der Höheren Lehranstalt für Informatik, Anlage 1.10 of BGBl. II
Nr. 262/2015 in the version of BGBl. II Nr. 383/2021. Never add, shorten or reword a competence from memory: what is not in the
file is not a competence of the Lehrplan. If the user knows of a newer version, stop and ask for its text.

## Which semesters belong to which year

| Year | Semesters | Curricula |
| --- | --- | --- |
| I. Jahrgang (POSE only; one text for both semesters, `year`) | 1, 2 | `POSE 1` |
| II. Jahrgang | 3, 4 | `POSE 2`, `WMC 2` |
| III. Jahrgang | 5, 6 | `POSE 3`, `WMC 3` |
| IV. Jahrgang | 7, 8 | `POSE 4`, `WMC 4` |
| V. Jahrgang | 9, 10 | `POSE 5`, `WMC 5` |

The odd semester is `first`, the even one `second`.

## 1. The legal competences

1. `list_curricula`, then `get_curriculum` of the one the teacher names. It may hold `legalCompetences` and `competences` already:
   keep their `id`.
2. Take every bullet under **Bildungs- und Lehraufgabe** of the year's two semesters, in order. One bullet is one **legal
   competence** (Gesetzes-Kompetenz).
3. `description` is the bullet **word for word**, with "Die Schülerinnen und Schüler können" before it and a full stop. An obvious
   typing error of the source stays; tell the teacher about it.
4. `subjectMatter` is the *Lehrstoff* of that semester that belongs to the bullet, word for word; where the regulation does not part
   it by bullet, the semester's whole Lehrstoff. `source` names where it stands, e.g. "Anlage 1.10, BGBl. II Nr. 262/2015 idF
   BGBl. II Nr. 383/2021, 7. Semester". `semester` is `first`, `second` or `year`.
5. `name` is a short name of two to five German words, e.g. "Verteilte Systeme entwickeln". Show all of them in a table with semester,
   sentence and Lehrstoff, let the teacher change the names, and write with `set_legal_competences` only after they agree. The call
   replaces the whole list; a legal competence left out is removed, its competences stay without one.

Nothing is ticked on a legal competence and no column assesses it: it is the reference the competences stand under.

## 1a. The competences

A legal competence is often too coarse to assess ("... können verteilte Systeme entwickeln und testen"). The teacher splits it into
competences that a test, a homework or a project can assess one by one.

1. For each legal competence **propose** two to five competences from its sentence and its Lehrstoff and from the pages of the
   curriculum, each with a short `name` and, where it helps, a `description` in your own words. These are proposals, not the
   regulation's text: say so, and never put words into `description` of a legal competence that are not in the file.
2. Show them under their legal competence as `1.1`, `1.2`, ... and let the teacher change, merge and drop them. **The teacher
   decides**; write with `set_competences` only after they agree, each entry with the `legalId` of its legal competence. The call
   replaces the whole list: a competence left out is removed with its ticks, so keep the `id` of every one that stays.
3. A curriculum migrated from before has one competence per legal competence, with the same name and text. Offer to split those
   first, and keep the `id` of the competence whose ticks are to stay.
4. Name each legal competence that has no competence afterwards: the curriculum's page marks it as a gap.

## 2. The ticks

1. Read the pages of the curriculum (`read_file`) and propose for each page which competences (never legal competences) it really teaches or, for homework, tests
   and projects, assesses. Few and certain is better than many: a page that only touches a matter gets no tick.
2. An online test takes the competences of the presentations and technology sheets of its units by itself. Do not tick those again.
3. Show the proposal as a table, block by block, with one reason per tick. **The teacher checks and decides**; a tick later says that a
   student was assessed in this competence, which a grade rests on. Write with `set_competence_ticks` only after they agree.
4. Name each competence that no graded work carries, and propose which planned test, homework or project could take it.
