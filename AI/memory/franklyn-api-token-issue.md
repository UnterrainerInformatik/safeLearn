---
name: franklyn-api-token-issue
description: "Franklyn (Prüfungsüberwachung der HTL Leonding) – Anbindung an safeLearn wartet auf Issue #517 (Personal API tokens)"
metadata:
  node_type: memory
  type: reference
  originSessionId: 9078e575-1d97-4890-bc1d-5f73a1a1cd25
  modified: 2026-12-22T08:24:38.182Z
---

Franklyn (`franklyn.htl-leonding.ac.at`, Proctor unter `/proctor/`) ist ein Schülerprojekt eines Kollegen von Gerald, Repo `github.com/2526-4ahitm-itp/2526-4ahitm-franklyn` (öffentlich, MIT).

Am 2026-12-22 hat Gerald dort über sein Konto `guFalcon` das Issue #516 eingestellt; es wurde am selben Tag nur wegen der falschen Vorlage geschlossen (verlangt: „Feature Request“). Nachfolger, gleicher Tag: #517 „[FEATURE REQUEST] Personal API tokens“: https://github.com/2526-4ahitm-itp/2526-4ahitm-franklyn/issues/517 – inhaltliche Antwort steht aus.

**Why:** Gerald möchte aus safeLearn heraus Franklyn-Exams anlegen und den PIN zurückbekommen. Dafür gibt es bei Franklyn weder MCP noch einen Zugang für Fremdsysteme; der einzige Keycloak-Client ist der Browser-Client `proctor` in der eigenen Realm `franklyn` (gleiche Schulanmeldung, aber Tokens der Realm `unterrainer` gelten dort nicht).

**How to apply:** Keine Kopplung gegen die GraphQL-Schnittstelle (`/api/graphql`) bauen – sie wird laut Issue #397 durch einen Go-Server mit Connect-RPC (Branch `feat/go`) ersetzt. Vor weiterer Arbeit den Stand von #517, #397 und #434 (BFF/Cookies) nachlesen.
