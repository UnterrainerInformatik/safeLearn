# Addendum to BRIEF.md for the programme Medientechnik (Anlage 1.11 Informationstechnologie)

Read BRIEF.md first; everything there holds, with these differences:

- The parsed text of Anlage 1.11 is in `parsed_hitm.json`. Prefix every view.py and gen.py call with `PARSED=parsed_hitm.json`,
  e.g. `PARSED=parsed_hitm.json python3 -I view.py SEW` and `PARSED=parsed_hitm.json python3 -I gen.py SEW hitm_names_SEW.json > hitm_out_SEW.json`.
  Source text: ../ris/a111.md (Anlage 1.11), ../ris/a1.md (Anlage 1).
- Name your files `hitm_names_<KEY>.json` and `hitm_out_<KEY>.json`. Never edit a file you did not create.
- In every names file for a subject of Anlage 1.11 set `"base": "Anlage 1.11, BGBl. II Nr. 262/2015 idF BGBl. II Nr. 2/2023"`.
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
