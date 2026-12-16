---
name: securelectures-topics-layout
description: "secureLectures-Korpus liegt seit 2026-12-16 in TOPICS/<Jahrgang>/<Themenordner>/ mit Namensmuster; Code gehört nach HTL-LEO-WMC, nie in den Share"
metadata:
  type: project
---

Seit 2026-12-16 liegt das Unterrichtsmaterial in Themenordnern: `TOPICS/POSE 3|WMC 4|WMC 5/(NN) <Thema>/(NN) <Titel> (<ART>).md`, z. B. `TOPICS/WMC 4/(04) JPA/(04) Queries (PRES).md`; die Position am Ordner ist optional (`Scrum`, `LLMs` haben keine). Kommt ein Dateiname mehrfach vor (`(01) Basics (PRES)`), wird mit vollem Pfad verlinkt. Vom 15. auf den 16.12. lag es kurz flach mit dem Thema im Dateinamen. Arten: PRES, TECH, EXE, HW, MTST, STST, PROJ. Angaben für eine Klasse liegen im Klassenordner, Altes in `archive/TOPICS/`. Der Root-Ordner hieß nur am 2026-12-15 kurz `topics/`; Gerald will beide in Großbuchstaben. Code kommt in die GitHub-Org `HTL-LEO-WMC`.

**Why:** Gerald wollte alles zu einem Thema beisammen haben statt in sieben Ordnern.
**How to apply:** Neues Material so benennen und ablegen; alte Pfade stehen in `mapping.md` der Changes `securelectures-topics-layout` und `securelectures-topic-folders`. Nach einem Umzug vieler Dateien den Container neu starten: chokidar verliert dabei Ordner aus der Beobachtung. Beim Umbenennen Links und Exam-DB-Pfade mitziehen ([[securelectures-exam-db-restore]]). Bei reinen Pfadänderungen will Gerald keine Vorlaufzeit und keine Ankündigung („einfach so“). Siehe [[securelectures-content-nextcloud]].
