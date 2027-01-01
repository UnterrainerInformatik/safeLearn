# ris-curriculum

Scripts that entered the legal competences of the four programmes (`hif` Anlage 1.10, `hitm` Anlage 1.11,
`hel` Anlage 1.5, `hbg` Anlage 1.3, common subjects Anlage 1) from the consolidated RIS text of 2027-01-01
into htl.dev. The work came from the change `class-curriculum` (archived as `2027-01-01-class-curriculum`).

- `BRIEF.md` and `BRIEF_<programme>.md` describe the procedure per subject.
- `parse*.py` splits an Anlage into modules, sentences and subject-matter lines; `view.py` prints them.
- `gen.py` builds the list word for word from the parsed text and a names file; the names files are in one
  folder per programme. `merge.py` joins a subject made of two parts.
- `verify.mjs` compares the generated lists with the instance through a logged-in browser (`FILES=` selects
  the curricula); `dump.mjs` writes one curriculum with its ids to a file; `compare.mjs` compares a dump with
  the expected state; `preamble.py` builds the entries "Bildungs- und Lehraufgabe aller Bereiche".
- Known gaps of the parser: a sentence written inline without a dash, an area that changes in the middle of
  a list, subject matter without an area heading, area names that differ between the task and the subject
  matter (even only in the dash). `*_fix_*.py` and `mk_hel_hwe_mtrs.py` show the repairs.

The sentences and the subject matter are the regulation's words. Which subject-matter lines belong to which
sentence is a judgement wherever a names file carries a `map`: the regulation gives the two lists side by
side without linking them. These maps were read against the regulation a second time on 2027-01-02
(`WIR`, the mathematics supplements of all four programmes, `NW`, `E`, `SOPK`, Laboratorium); nothing was
changed. Each line goes to the sentences of its heading; in `E` the topic lines go to the receptive
sentences and the text-type lines to the productive ones; in `SOPK` two sentences have no line of their own
in their semester and carry the nearest one ("Konstruktive Konfliktlösung", 3rd semester; "Normen, Regeln
und Verantwortung", 4th semester); Laboratorium has one line per grade.

The scripts read the parsed files and the regulation's text from a session scratch folder that is not kept;
download the Anlagen from the RIS again and run `parse*.py` before using them.
