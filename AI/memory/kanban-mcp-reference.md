---
name: kanban-mcp-reference
description: "Vorbild für MCP mit Keycloak-Browser-Login ist das Kanban-Projekt (kanban.elite-zettl.at), Doku in ~/source/cms/java/kanban/docs/mcp.md"
metadata:
  node_type: memory
  type: reference
  originSessionId: dc4db4d2-e230-4e5e-ac38-624757726734
  modified: 2026-12-01T13:32:14.843Z
---

Gerald hat MCP mit Keycloak-Login zuerst für `kanban.elite-zettl.at` gebaut (Repo `~/source/cms/java/kanban`, Doku `docs/mcp.md`, Hilfeseiten unter `client/.../resources/help/`). Muster: `/mcp` Streamable HTTP, `401` + Protected Resource Metadata → Keycloak-Realm, vorregistrierter Public Client mit PKCE und fixem Callback-Port 33418, Audience-Mapper (Keycloak ignoriert `resource`), kein DCR, offene `/ai`-Seite für „Lies … und verbinde dich“.

**How to apply:** Bei MCP-/OAuth-Fragen für safeLearn dort nachsehen statt neu zu erfinden; Change `mcp-endpoint` (angelegt 2026-12-01) baut darauf auf. Siehe [[architecture-doc]].
