# Addendum to BRIEF.md for the programme of Anlage 1.5 (Elektronik und Technische Informatik)

Read BRIEF.md first; everything there holds, with these differences:

- The parsed text of Anlage 1.5 is in `parsed_hel.json`. Prefix every view.py and gen.py call with `PARSED=parsed_hel.json`,
  e.g. `PARSED=parsed_hel.json python3 -I view.py SEW` and `PARSED=parsed_hel.json python3 -I gen.py SEW hel_names_SEW.json > hel_out_SEW.json`.
  Source text: ../ris/a105.md (Anlage 1.5), ../ris/a1.md (Anlage 1).
- Name your files `hel_names_<KEY>.json` and `hel_out_<KEY>.json`. Never edit a file you did not create.
- In every names file for a subject of Anlage 1.5 set `"base": "Anlage 1.5, BGBl. II Nr. 262/2015 (konsolidierte Fassung vom 01.01.2027)"`.
- Almost all bullets and Lehrstoff lines here carry areas ("Bereich ..."). gen.py puts the area into the sentence
  ("... können im Bereich X ...") and matches Lehrstoff by area: with equal counts in an area 1:1, else every bullet of the area gets all
  lines of that area. That default is right in most modules; give a `map` only where a bullet would get no Lehrstoff or a clearly wrong one.
- Before sending, check the generated file: every description is a whole sentence of the regulation (no "können im" that is not
  followed by "Bereich", no sentence ending in "und im." or without its verb), no empty subjectMatter, names unique, at most 24 per grade.
  Known parser gaps to look for in the source: a sentence written inline without a dash; an area that changes in the middle of a list
  (the bullet before it then ends in "und im"); Lehrstoff without an area heading; a heading such as "9. Semester:" missing.
  If gen.py cannot produce the right text for an entry, repair that entry with a small script of your own that reads gen's output and
  writes the final file (see fix_am.py for an example) - take the wording from the source file, never from memory - and say so in the report.
- You will have to type the payload into the tool call: copy it exactly from the generated file. It is compared mechanically afterwards.
- merge.py (for a subject made of two parts) sorts by grade and semester.
- Some subjects here (Laboratorium, Prototypenbau) have no semesters: a grade's text stands under "III. Jahrgang:" etc. alone; gen.py then
  stores semester "year". A preamble "Bildungs- und Lehraufgabe aller Bereiche" / "Lehrstoff aller Bereiche" has no grade: skip that module and
  say what it contains. Where a grade has Lehrstoff but no bullets of its own (e.g. it refers to another grade or writes its sentence inline),
  read the source and say exactly what stands there; add the entry by hand from the source only if it is a complete sentence of its own.
