<!-- Offene Punkte, die noch nicht zu einem OpenSpec-Change geworden sind.
     Format: # <Kategorie>, darunter ## <Titel>, gefolgt von einer freien Beschreibung.
     Ein Eintrag wird gelöscht, sobald daraus ein Change unter openspec/changes/ entstanden ist
     (der Change trägt dazu die Zeile "Source: AI/open-proposals.md" in proposal.md). -->

# Directory-Search

## Offen: Aufbewahrungsregel läuft nirgends
Die 2026-09-10 beschlossene Regel — ein föderiertes Konto verschwindet, sobald ein voller LDAP-Sync es in der Quelle nicht mehr findet (Capability `realm-directory-integrity`) — ist nicht scharf geschaltet: beide Provider stehen auf `fullSyncPeriod=-1`/`changedSyncPeriod=-1`, es läuft also kein periodischer Sync. Und Keycloaks voller Sync *entfernt* von sich aus nichts; er importiert und aktualisiert nur. Was tatsächlich aufräumt, ist der Mechanismus, der beim Provider-Split am 2026-09-13 sichtbar wurde (siehe [[keycloak-dead-federation-link-deletes-on-read]]): ein Konto, dessen Provider es nicht mehr findet, wird beim nächsten Zugriff gelöscht. Zu klären, bevor die Regel als umgesetzt gilt.

Dazu am 2026-09-13 beobachtet: **manuell ausgelöste Syncs setzen `lastSync` nicht.** Nach zwei vollen Syncs über `ldap-teachers` steht dort immer noch gar kein `lastSync`, und `ldap-students` trägt unverändert seinen Wert vom 2025-10-19. Damit ist „Sync changed users" hier kein Delta: auf `ldap-teachers` beginnt das Fenster bei 1970 (also faktisch ein Full Sync), auf `ldap-students` im Oktober 2025. Solange kein periodischer Sync läuft, ist „Sync all users" die einzige Variante mit vorhersagbarem Verhalten — bei 1.978 Konten kostet sie ohnehin nur Sekunden (heute: 3,1 s für 1.721 Studenten, 1,0 s für 250 Lehrer).

# Permissions

# Gradebook

# Exam


## Sitzplan: durchgehend leere Reihen und Spalten schmal zeichnen, kleinere Kacheln in der Live-View
Seit `seating-read-view-crop` zeichnen die Ansichten, in denen Bänke nicht verschoben werden können, nur das umschließende Rechteck der Bänke; Reihen und Spalten *zwischen* den Bänken (Gänge, freie Reihen) bleiben aber in voller Zellgröße stehen. Vorschlag: eine Reihe, die über die ganze gezeichnete Breite keine Bank enthält (ein „Strahl" quer durch den Plan trifft nichts), wird nur noch etwa 1/3 so hoch gezeichnet; eine durchgehend leere Spalte nur etwa 1/3 so breit. Gänge und freie Reihen bleiben als schmaler Streifen sichtbar, die Bänke rücken optisch zusammen, ihre Lage zueinander bleibt erhalten.

Gilt im Sitzplan allgemein für die nicht-editierbaren Ansichten, vor allem aber für die Plan-Ansicht der Live-View eines Tests. Dort sollen die Kacheln zusätzlich insgesamt etwas kleiner werden.

Zu klären: ob das Schmalzeichnen auch für Popup/Sitting-Seite/geschlossenes Jahr gilt oder nur für die Live-View (Wortlaut: „im Seating-Plan, insbesondere … Live-View"); ob ein schmaler Streifen in der Live-View noch Drop-Ziel sein muss (er enthält keine Sitze, also eher nein); um wie viel die Live-View-Kacheln schrumpfen (Vorschlag: ~80 %); der Editor im offenen Jahr bleibt beim vollen 12 × 9-Raster.
