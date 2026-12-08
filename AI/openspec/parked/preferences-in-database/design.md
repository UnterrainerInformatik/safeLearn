## Context

`app.js` picks one identity layer per instance: `keycloakIdentity` or `readerIdentity` (`AUTH=none`). Each layer carries a `preferences` store with `read` (`GET /userattributes`), `write` (`POST /userattributes`) and `rememberLastVisited`. The permission context (`permission-context.js`) does not go through that store. It calls `fetchAccount` (Keycloak) or `accountFromCookies` itself and reads `account.attributes.config`. The `/` redirect reads `account.attributes.lastVisitedUrl` from the context.

Under Keycloak this means one account lookup per rendered page plus one `POST` of the whole attribute set per page for `lastVisitedUrl`. `setUserAttribute` serializes writes per account and lays later writes over older reads (participation-grades-and-fitting-decks D3), because a full-set `POST` can otherwise restore a stale `config`.

The exam module is loaded only with `EXAM_MODULE=on`. Nothing outside `exam/` imports from it, and it hands its parts to `app.js` through the result of `init()`. It identifies people by directory username (`exam-foundation`).

## Goals / Non-Goals

**Goals:**
- With the module running, `config` and `lastVisitedUrl` are kept in the module's database and Keycloak is not touched for them after a one-time copy.
- No preference-related Keycloak lookup or write per page view.
- The page script, the MCP fixed preferences and the anonymous cookie store stay as they are.

**Non-Goals:**
- A database for tier 2 without the module. That instance keeps Keycloak.
- Removing the attributes from Keycloak, or a migration back from the database to Keycloak.
- Learning-route progress (the other follow-up in plan section 10).

## Decisions

### D1: The module hands a preference store to the core, as it does with embed handlers

`init()` gains `preferenceStore` in its result. `app.js` replaces `identity.preferences` with it when the module is active and `identity.mode === "keycloak"`. `AUTH=none` with the module is refused at start already. The store has the existing three methods plus `account(req)`, which answers the shape the context reads today: `{ attributes: { config, lastVisitedUrl } }`. `permission-context.js` gets a `registerPreferenceAccount(fn)` hook. The context calls the registered function instead of `fetchAccount` when one is registered, and `accountFromCookies` stays as it is for `AUTH=none`.

*Alternatives:* a core SQLite file independent of the module. Rejected because tier 2 has no database by design (plan section 3), and a second database file needs its own backup and migrations. A second alternative was letting core import `exam/`. Rejected because it breaks the module boundary that lets `exam/` be removed by deleting a directory.

### D2: One row per username, columns per value

Migration `032-reader-preference.sql`:

```sql
CREATE TABLE reader_preference (
  username TEXT PRIMARY KEY,
  config TEXT,
  last_visited_url TEXT,
  updated_at TEXT NOT NULL
);
```

The key is the session's directory username (`identityOf` in `exam/gate.js`), as everywhere in the module. Writing `config` updates only the `config` column and remembering the page updates only `last_visited_url`. A page's late write can therefore never restore an old block. The per-account write chain is not needed for this store and stays only for the Keycloak store. `config` is stored as the JSON text the page sends, with the same 3 KB bound the cookie store applies (`maxConfigBytes`). A larger block is refused. `last_visited_url` goes through the same same-path check and 2048-character limit as the cookie store. Both helpers move from `reader-preferences.js` into exports both stores use.

### D3: Copy on first read, never write back

`account(req)` reads the row. With no row it calls `fetchAccount(req)` once, inserts a row with the account's `config` and `lastVisitedUrl` (or NULLs), and answers it. `INSERT ... ON CONFLICT DO NOTHING` followed by a re-read handles two first requests of one reader racing. If `fetchAccount` throws, no row is inserted. A `SessionEndedError` propagates as today. Otherwise the error propagates as a failed lookup, so the context settles on defaults (`lookupFailed`), and the next request tries again.

Keycloak attributes are never written by this store. A rollback (module off) reads the values of the switch day. That is accepted: they are view toggles and a page URL, not records.

### D4: `GET /userattributes` answers the cookie store's shape

Under Keycloak `read` refreshes the token and answers `req.user`. The page reads only `accessTokenDecoded.config` (`obsidian-page.js`), and the token claim `config` comes from Keycloak's attribute mapper. With the database store that claim would be stale. `read` answers `{ accessTokenDecoded: { config } }` from the row, exactly as `readerPreferences.read` does. It still calls `refreshAccessToken(req)` first, so the route keeps the session's token fresh as before.

The lookup-count diagnostic: `GET /userattributes` exposes `accountLookups` today because it answers `req.user`. The database store's `read` keeps that field in its answer (`accountLookups: req.user.accountLookups ?? 0`), so `test/checks/permissions.js` and `test/checks/search.js` can still count.

### D5: Failure handling

A thrown database error in `account(req)` is a failed lookup: defaults for the request, logged once by the context as today. A failed `write` answers `false`. `rememberLastVisited` logs and swallows the failure, as it does today. There is no fallback to Keycloak, because two stores that both answer would silently diverge.

### D6: Leavers

`exam/retention.js` deletes `reader_preference` rows of the usernames it deletes, inside the same transaction, outside the counted kinds. Teachers' rows stay.

## Risks / Trade-offs

- [The module stops at start (e.g. a migration fails) on an instance that already switched] → Keycloak serves the switch-day values until the module runs again. Mitigation: the start log already names the disabled module. No action beyond documenting it.
- [The first page of every reader after the deploy costs one Keycloak lookup as today] → Once per username, then never again.
- [The token claim `config` and the database diverge] → The token claim is only read by `GET /userattributes`, which D4 replaces. A grep for `accessTokenDecoded.config` and `attributes.config` during apply confirms no other reader.
- [Shared demo accounts in the harness] → Each harness run has its own database (`EXAM_DB_PATH`), so preference writes of one run no longer reach the shared Keycloak accounts. The run's first read copies the account's values. The harness already sets `sl: 0` before relying on `/`.

## Migration Plan

Deploy with migration 032. The automatic backup before a migration covers the database. Rows fill in as readers come. Rollback: switch the module off or deploy the previous image. Keycloak then serves its switch-day values, and the unused table is harmless.

## Open Questions

None.
