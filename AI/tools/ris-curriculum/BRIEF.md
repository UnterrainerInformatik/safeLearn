# Task: enter legal competences of an Austrian HTL curriculum into htl.dev

The admin (the user) approved this write. For each subject assigned to you, write its "legal competences"
into the safeLearn instance htl.dev with the MCP tool `mcp__htl-dev__set_legal_competences`
(load its schema with ToolSearch `select:mcp__htl-dev__set_legal_competences`). One legal competence = one
bullet sentence of the regulation's "Bildungs- und Lehraufgabe", word for word, with its "Lehrstoff".
Do not call any other tool that changes data. Do not touch curricula not assigned to you.

Work dir: /tmp/claude-1000/s/393573319692/scratchpad/work (source text: ../ris/a110.md = Anlage 1.10 Informatik,
../ris/a1.md = Anlage 1, common subjects). Everything is already parsed into parsed.json.

## Steps per subject KEY
1. `python3 -I view.py KEY` prints the parsed modules: `--- m<i> grade g sem s (Nb/Ml)`, bullets `b<j>`, Lehrstoff lines `l<j>`,
   `[area]` = a "Bereich" heading. Read all of it. If something looks mis-parsed, check the source file.
2. Write `names_KEY.json` (your own file; never edit names.json, parsed.json, gen.py):
   `{"KEY": {"full": "<subject's full name as in the regulation, normal case>", "base": "<see below>", "mods": {"<i>": {"n": ["name of b0", "name of b1", ...], "map": [[0],[1,2],...]}}}}`
   - `n`: one short German name per bullet, a noun phrase naming the sentence's topic, at most 80 characters, unique within the whole
     curriculum (two similar sentences in different semesters need different names). Examples of the style already stored:
     "Formale Sprachen und Grammatiken", "Nebenläufige Programmierung", "Komplexe Programme mit fertigen Komponenten".
   - `map` (optional): per bullet the list of Lehrstoff line indices that belong to it. Leave it out when the module has as many
     Lehrstoff lines as bullets in the same order (then 1:1), or when bullets and lines carry areas (then they are matched by area).
     Otherwise decide by content; every Lehrstoff line that is content of this subject should go to at least one bullet; one line may
     go to several bullets. A bullet needs at least one line where the module has any.
   - A module you leave out of `mods` is skipped. Skip only modules that are not this subject's per-grade content (parser junk,
     a preamble without a grade, text of a following section). Trailing junk Lehrstoff lines: just do not map them
     (gen.py warns "unused lehrstoff" - check each warning is intended).
   - Optional `"key": "<parsed key>"` when the file's top-level name differs from the parsed key.
3. `python3 -I gen.py KEY names_KEY.json > out_KEY.json` (stderr shows counts per grade). It builds description, subjectMatter, source,
   grade and semester itself from the regulation's text; never retype or change those texts.
4. Read out_KEY.json and call set_legal_competences with `curriculumId` and the array exactly as generated (the call replaces the whole
   list of that curriculum, so always send the complete array of all grades in one call). Limits: 24 per grade, texts 1000 chars.
5. Check the answer: number of entries per grade equals gen's counts, `removed` is as expected.

## Report back (short)
Per subject: curriculum id, entries per grade, every module where you chose a `map` by judgement (module, mapping, one line why),
every skipped module, anything in the regulation's text that looks wrong, and any refused call with its message.
Do not paste the payloads.
