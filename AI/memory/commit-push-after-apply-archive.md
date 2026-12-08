---
name: commit-push-after-apply-archive
description: "Nach /opsx:apply und /opsx:archive immer committen, pushen und gleich nach secureLectures mergen, ohne nachzufragen"
metadata:
  node_type: memory
  type: feedback
  originSessionId: 8b04b061-5883-41bf-b261-e63cfdac8cfe
  modified: 2026-11-17T08:09:24.351Z
---

Nach jedem abgeschlossenen `/opsx:apply` und jedem `/opsx:archive` committen und `git push` ausführen, ohne vorher zu fragen. Ausnahme Staging: Braucht der folgende Archive-Schritt die Apply-Änderungen noch uncommittet, bleiben sie nach dem Apply nur gestagt, und nach dem Archive wird alles zusammen committet und gepusht.

**Why:** Gerald hat es am 2026-11-17 bestätigt („immer nach apply oder archive pushen ohne nachzufragen“). Vorher kam die Bitte nur über eine andere Claude-Session (overmind-gui), sie wurde aber erst nach Geralds eigener Bestätigung übernommen.

**How to apply:** Das gilt für apply und archive, nicht für bloße Proposals oder Zwischenstände; die gehen mit dem nächsten apply-Commit mit, wenn Gerald nichts anderes sagt. Direkt nach jedem solchen Push in safeLearn auch nach secureLectures mergen und pushen, ohne Nachfrage — im Checkout `/home/psilo/source/htl/doc/secureLectures` bzw. `/mnt/data/source/HTL/secureLectures` (je nach Rechner, wie beim Nextcloud-Pfad; Remotes `origin` = guFalcon/secureLectures, `public` = safeLearn): `git fetch public && git merge --no-edit public/master && git push origin master`, Reihenfolge wie in [[securelectures-sync-order]]. Danach mit `gh run list -R guFalcon/secureLectures` prüfen, dass ein Deploy-Run für den neuen HEAD läuft ([[securelectures-deploy-path-filter]]). Gerald hat das am 2026-11-17 verlangt („mach das in diesem Repo auch immer gleich mit“). Merge-Konflikte oder ein fehlschlagender Push werden gemeldet, nicht blind aufgelöst.

**Erweitert 2026-11-30:** Gerald: „Du darfst und sollst immer nach secureLectures pushen bitte.“ Gilt für jede fertige, nach safeLearn gepushte Arbeit, nicht nur apply/archive. Vor dem Merge `git fetch origin` und `origin/master` mit einmergen: der lokale Checkout hinkt oft hinterher (am 2026-11-30 zehn fremde Merge-Commits), sonst wird der Push abgelehnt.

**Erneut bestätigt 2026-12-08:** „du darfst immer nach secureLectures mergen und pushen“ — auch bei einem Teilstand eines Applys. Blockt der Auto-Mode-Classifier den Merge-Befehl, das als Rechtefrage melden, nicht als inhaltliche Rückfrage.

**Nochmals 2026-12-08 (nach /opsx:archive mcp-column-tools):** „ja. immer IMMER“, nachdem der Classifier den Merge erst geblockt hatte. Der Merge nach secureLectures gehört fest zum Abschluss, er ist keine Frage. Den Befehl als einzelne `git -C /mnt/data/source/HTL/secureLectures …`-Aufrufe absetzen statt `cd … && …`, damit Allow-Regeln greifen können. Eigene Permissions oder `autoMode`-Regeln darf Claude sich nicht selbst schreiben (wird als „Undermining Oversight“ geblockt), die trägt Gerald in `AI/claude/settings.local.json` ein.
