---
name: securelectures-conventions-file
description: Das Datei- und Namensschema von secureLectures steht in CONVENTIONS.md im Nextcloud-Skills-Ordner; die Skills lesen es über get_conventions
metadata:
  type: reference
---

Ordner, Dateinamen, Einheiten, Code-Repos und Fragenpool-Regeln von secureLectures stehen in
`~/nextcloud/secureLectures-skills/CONVENTIONS.md` (live auf htl.dev, MCP-Werkzeug `get_conventions`).

**Why:** Die Core-Skills in safeLearn kennen nur Vorgabewerte; die Instanz entscheidet (Change `skills-instance-conventions`, 2026-12-15).
**How to apply:** Schema-Änderungen dort eintragen, nicht in den Core-Skills; kein Deploy nötig. `HAND` als Art für Handouts ist vorläufig, bis Gerald eine nennt. Siehe [[securelectures-topics-layout]], [[securelectures-skills-mount]].
