# Development
Here you can find what the Keycloak realm behind a development instance has to look like, so that `npm test` runs and so that the checks it runs actually prove something.

[Back](README.md) to the main page.

For what the suite does and how to run it, see [testing](docs-testing.md). For the general client setup, and for hosting SafeLearn against a school LDAP, see [keycloak](docs-keycloak.md). This page is about the realm you develop and test against.

## Local exam demo data

With the exam module enabled, run `npm run demo:exam` to seed an empty local exam database with an open school year, a `4AHIF` class, the `student` roster account, a teacher, and an Informatik course with sample lessons and plan entries. The command is safe to repeat and refuses to seed over unrelated existing school data. It prints the plan URL; sign in to the development realm as `student` / `student`. Configure the same `SCHOOL_PERIODS` in `.env` for the running app; the seed command uses a small demo schedule when that variable is unset.

## Such a realm has no LDAP, on purpose

A production instance takes its roles from the school's directory: `getLdapGroups` reads the `ldap` claim, pulls every `OU=…` out of it and maps `Teachers` to `teacher` and `Students` to `student`.

A development realm has none of that, and should not get it. It exists to try SafeLearn out, to show it to people and to run the suite against, its accounts are public, and its passwords are printed in `README.md`. Wiring a directory into it would give a shared open realm a dependency it has no business having.

The consequence is worth stating plainly, because it decides everything below:

> **Without LDAP, every role is a client role of the client `safeLearn`.**
> There is no `ldap` claim, so `rolesCalculated` stays empty and the LDAP source contributes nothing. What a session can be addressed by comes down to its client roles plus its own display name — the two remaining sources [permissions](docs-permissions.md) describes.

Both paths are the same code and produce the same flat role set, so a role behaves identically whichever way it arrived — a client role named `Students` is canonicalized exactly like an LDAP unit named `Students`. Developing against client roles therefore verifies the LDAP path too, apart from the claim parsing itself.

That flat role set is assembled **once per request**, in `permission-context.js`, together with the session's view preferences and one reference time. Every directive a request evaluates — a whole-file one in the navigation tree, an inline `@@@` block of the document, the teacher switch in the top bar — is decided against that one context, so a request cannot answer the same question two ways, and the identity provider is asked for the preferences at most once no matter how many directives the page carries.

## What the realm needs for `npm test` to run at all

Without these the run fails outright rather than passing weakly. The ordinary client setup is in [keycloak](docs-keycloak.md); these are the parts the suite depends on specifically.

* **`http://localhost:8080/auth/callback` is a registered redirect URI** on the client. The port is not a free choice — SafeLearn derives the redirect URI from its server URL, so another port needs its own entry.
* **The user attribute `config` is declared in the realm's user profile and mapped into the token**, editable by the user. Every content check writes a known preference block through the account API before it asserts anything; a realm that refuses the write fails the run with `the identity provider refused the write`.
* **Every test account can log in without being interrupted.** See the next section — this is the one that bites.

### Two user-profile settings that are easy to miss on a fresh install

Both live in *Realm settings → User profile*, and both cost an afternoon of confusion if they are wrong.

**1. Every account needs an email address.** If *Email* is a required attribute, an account without one is sent to **Update Account Information** on its first login. The OIDC flow then stops at `login-actions/required-action?execution=VERIFY_PROFILE` and never reaches the application. The harness reports this as:

```
the flow never left the identity provider
```

which reads like a wrong password but is not one — the password was accepted, the profile was not. The screenshot the harness leaves in `test/.runtime/` shows which field is missing. A fake address such as `student5b@example.invalid` is enough; nobody reads that mailbox, the field only has to be non-empty.

**2. `lastName` must not be required.** This is a deliberate deviation from a default install, and it exists for exactly one account. The reserved-name guard can only be exercised by a user whose *entire* display name equals a built-in role — and since the `name` claim is `firstName + " " + lastName`, that account has to leave one of the two fields empty. With *Last name* required, it cannot log in at all, and the guard stays unverifiable.

Set *Last name* to not-required when you build the realm. It is the kind of thing that gets restored to the default on a reinstall and then quietly costs you a test.

## The accounts

Username and password are identical for every account, the way `student`/`student` already is. That is acceptable here only because none of these accounts has any privilege outside the client `safeLearn`.

### Client roles

On the client `safeLearn`, under *Roles*: `admin`, `teacher`, `examParticipant`, `student-images`, `4AHIF`, `4BHIF`, `5BHIF`, and — for the synthetic accounts described further down — `student`, `students`, `teachers`.

Capitalization does not matter, `hasRoles` compares everything trimmed and lowercased — against the role set the request resolved once, as a set membership rather than a lookup of its own — but the class roles are conventionally written in capitals.

### A student holds no role, and that is the point

At a real school **no pupil carries the role `student`**. The directory has no unit that would produce it, and that is the normal case for something like 98% of all users. A student is a session that is neither `admin` nor `teacher` — nothing more.

The application already works this way: the teacher/student toggle does not grant `student`, it strips `teacher`, `teachers` and `admin`. What remains is a student.

An account with an empty role list is therefore the *most* realistic account in the realm, not the most deficient one. That is why the accounts below fall into two groups, and it matters which is which.

### Accounts that mirror production

These are what a school's directory actually produces: a teacher with classes, an administrator, pupils with a class role or with no role at all.

| USER = PASSWORD | FIRST | LAST | CLIENT ROLES | WHAT IT COVERS |
| --- | --- | --- | --- | --- |
| `student` | Stu | Dent | *(none)* | The ordinary pupil. Addressable only by display name, which is what `@@@ Stu Dent` demonstrates. |
| `teacher` | Tea | Cher | `teacher`, `examParticipant`, `4AHIF`, `Gerald Unterrainer` | Everything teacher-facing, the exam view, and a class role. The role named after a person demonstrates that a client role may carry a display name. |
| `admin` | Ad | Min | `teacher`, `admin`, `student-images` | The `@@@ admin` block, the admin short-circuit, and that the teacher-view downgrade takes both away. With `student-images` (since 2026-11-27) it is the teacher who sees students' photos and imports them (`student-photos`); `teacher` deliberately lacks the role, so the harness's two teacher logins show both sides without a third. Importing no longer needs `admin` (`photo-import-without-admin`); that side has an account of its own, `phototeacher`. |
| `phototeacher` | Photo | Cher | `teacher`, `student-images` | A teacher who holds `student-images` without `admin` (since 2027-01-01): imports photos for the own classes only, is offered no deletion. Logged in only by the photo group of `test/exam.test.js` (`sharedSession("photoTeacher")`), so it costs the content suite no login. Its twin for the exam lane is `phototeacher2`, with the same password. |
| `student5b` | Fuenf | Bhif | `5BHIF` | `@@@ 5bhif` and `md/test-fileperms-4bhif-5bhif-2ahif.md` from the permitted side, in the tree and by direct path. |
| `student4b` | Vier | Bhif | `4BHIF` | Isolates the 2099 window. The only entry naming this session in that directive is `4bhif[2099-…]`, so the block must stay hidden — the same block is granted to `4ahif` by an entry without a window. |

**The admin account holds `teacher` as well**, so it cannot show that `admin` *alone* grants anything: every teacher-facing block it sees, it would see without the admin role. The block that does prove the short-circuit is `@@@ 5bhif` in `md/test-perms.md` — the account holds no class role, so nothing but the short-circuit can make that block appear. Separating the two roles onto a sixth account would isolate it properly, at the cost of another login per run.

**The client role `admin` is not a Keycloak administrator.** It is a role of the client `safeLearn` and means nothing outside it. That is what makes `admin`/`admin` acceptable in an open realm — so never give that account a realm-management role, or the realm has a publicly documented administrator.

### The reserved-name account

A display name equal to a built-in role must not grant that role. Verifying it needs an account whose *whole* display name is one of `admin`, `teacher`, `teachers`, `student`, `students` — hence the empty last name, and hence the user-profile setting above.

| USER = PASSWORD | FIRST | LAST | CLIENT ROLES | WHAT IT COVERS |
| --- | --- | --- | --- | --- |
| `collision` | Admin | *(empty)* | *(none)* | The reserved-name guard. Its display name is exactly `Admin`; it must see nothing an admin sees, and the server log must carry the collision warning. |

This account is worth the deviation, because it is the only way to observe the guard against a real login. Verified against the live realm, side by side with the `admin` account that holds the role for real:

| | `collision` — named `Admin`, no roles | `admin` — holds `admin` |
| --- | --- | --- |
| `@@@ admin` block | absent | visible |
| teacher block | absent | visible |
| `@@@ 5bhif` block | absent | visible via the short-circuit |
| `md/test-fileperms-teachers.md` | refused | served |

**Careful when you put this account into the harness.** `roles(session)` in `test/harness.js` adds the display name to the role set unconditionally, which is what `hasRoles` did before the guard existed — so for this account the harness reports `admin` while the application grants nothing. Every check derives its expectation from that function, so they would all assert the opposite of the truth. `roles()` has to learn the same reserved-name rule before this account can join the generic checks.

### Accounts that exercise code paths a school does not reach

The role `student` exists in the code: an LDAP unit `Students` maps to it, and a client role of that name grants it. Another school's directory might well produce it. These two accounts hold the plural spellings so that the canonicalization can be observed at the source. They verify the code; they do not model your users.

| USER = PASSWORD | FIRST | LAST | CLIENT ROLES | WHAT IT COVERS |
| --- | --- | --- | --- | --- |
| `pluralstudent` | Plu | Ral | `students` | Canonicalization at the source: the role arrives in the plural, so `@@@ student` must still address it — and `@@@ students` must too. |
| `pluralteacher` | Plu | Rale | `teachers` | The same for the teacher side, which production *does* reach — the unit `Teachers` is real. |

Because `students` is canonicalized to `student` and the alias is projected back, `pluralstudent` ends up holding both spellings — so it also covers the `student`/`students` alias from the permitted side, and no account needs the singular role directly. Adding one would model nothing a real deployment has. The checks derive everything from `roles(session)`, so the run simply reports which side it exercised.

## What the suite does with them

`accounts` in `test/harness.js` is the list of logins the harness knows, and the content checks iterate over the roles named there — today `student` and `teacher`. An account that exists in the realm but not in that list is never logged in as, and the checks that would need it keep asserting only their denied half. Extending the list is a code change, not Keycloak work.

Weigh it against what it costs: every account in that list is one more real OIDC round-trip per run against a shared public identity provider. Adding all of them is not free, and the suite asserts its own login count precisely so that cost stays visible.

The gaps that remain because of this are recorded in [testing](docs-testing.md) under *What the corpus demonstrates but a run cannot assert*. Each of those entries expires the moment the account that closes it enters the harness — that file's rule is that an exception must not outlive its repair.

## Adding something the browser has to fetch

The server does not serve the application directory. It serves an allowlist of mounts in `app.js` — `/assets`, `/css`, `/md`, `/obsidian-page.js`, the four files under `/i18n/` the browser loads (`t.js`, `format.js`, `en.json`, `de.json`), the four `logo-*.png` files, `/index.html` and the two mermaid `dist` directories — and nothing else. That is deliberate: `keycloak.json` carries the OIDC client secret and has to sit next to `app.js` in every deployment, because that is where the application reads it from. A file that is merely present must not become a URL.

So when you add a stylesheet, a script, a font or a browser-side module and reference it from a rendered page, **it will not be served until you give it its own mount**. What you see is not a 404: the catch-all at the bottom of `app.js` redirects anything unmatched to the start page, so the browser gets 200 and a page nobody asked for, and the console complains about a stylesheet that arrived as HTML.

The fix is one line next to the other mounts:

```js
app.use("/your-prefix", checkAuthenticated, express.static(path.join(__dirname, "your-directory")));
```

Mount the narrowest thing that covers the reference rather than widening an existing mount, and keep the URL prefix the same as the one the page emits so nothing else has to change. `npm test` catches the omission for you: `test/checks/deployment-surface.js` walks every same-origin reference of a rendered page in all three views and fails on a reference that falls through to the start page.

## Interface language and formats

Every reader chooses, in the settings menu, a **language** for the interface (`en`, `de`) and, independently of it, a **format** for dates, times and numbers (`de-AT`, `en-GB`). Both are keys of the `config` preference block like `dm` — `lang` and `loc` — and the defaults are English and `de-AT`. `parsePreferences()` in `permission-context.js` turns a missing or unknown value into the default, so the server never sees anything else.

Everything lives in `i18n/`:

- `en.json`, `de.json` — the catalogs, BabelEdit's nested JSON with identical keys. `safeLearn.babel` is the BabelEdit project over both, English primary.
- `t.js` — `createT(catalog, fallback, lang)` returns `t(key, params)`: the chosen language, then English, then (a defect the test suite keeps from shipping) the key in brackets.
- `format.js` — `createFormat(loc, lang)`: `date`, `dateTime`, `time`, `clock`, `weekdayDay`, `number`, `percent` and the calendar names, all in `Europe/Vienna`, and the parsers `parseDate`, `readDate`, `parseTime`, `parseNumber`. A date-only value (`YYYY-MM-DD`) is formatted as a calendar day and never shifts.
- `server.js` — the server's side: `i18nOf(req)` gives `{ t, format, lang, loc }` for the request's reader, built once per request from its preferences.

`t.js` and `format.js` are free of DOM and Node code, and the browser loads the very same files from `/i18n/`. The page carries the reader's choice as `<html lang="…" data-sl-locale="…">`; the exam module's client (`exam/client/i18n.js`) reads it, fetches the catalog(s) in parallel with `/exam/api/me`, and `frame.js` exports `t` and `format` to every element module. `obsidian-page.js` loads no catalog: the few texts it shows come with the rendered page as `data-text-*` attributes.

**Adding a text.** Pick a key by surface — `app.menu.*`, `app.sidebar.*`, `exam.<surface>.*`, `exam.errors.<module>.*` — English and descriptive, never the text itself. Add it to both catalogs (in BabelEdit, or by hand with the same key in both files), and write `t("the.key", { param })` in the code. A count is two keys, `name_one` and `name_other`, chosen by `t("name", { count })`. A refusal of the exam module is raised with its key, `throw new InvalidInputError("exam.errors.…", params)`, and the module's error handler answers in the reader's language; a problem at a field is `problemAt(field, key, params)`.

**What the suite holds you to.** `test/i18n-catalog.test.js` fails when the two catalogs differ in their keys, when a key passed to `t("…")` (or written as an `"exam.errors.…"` literal) is in neither, when a catalog key is unused, and when a `t()` key is built at run time without being listed in its `computedKeys` with every key it can become. It also refuses any `toLocale…String()` or `Intl` date or number formatter outside `i18n/format.js`: every date and number goes through `format`, with the reader's locale, never the browser's. `test/i18n.test.js` holds `t()` and `format.js` to both formats.

**Adding a language.** A catalog file with every key, its code in `languages` and its name in `languageNames` (`i18n/t.js`), the file in the `/i18n/` mount list of `app.js` (it is built from `languages`), and, for its weekday and month names, an entry in `weekdayLocales` (`i18n/format.js`). A new format is an entry in `locales`; `format.js` reads its date pattern from `Intl`.

**Dates are entered with `<sl-date-input>`** (`exam/client/date-input.js`), never with a native `date` or `datetime-local` input, whose format follows the operating system. It shows and reads the reader's format, opens a month grid by keyboard, and is form-associated with an ISO `value` (`YYYY-MM-DD`, or `YYYY-MM-DDTHH:MM` Vienna time with `time`).

## Colours, schemes and themes

The reader's stylesheets name no colour. They use the `--sl-*` variables of `css/tokens.css`, which holds every colour, the reading width, the margins and the radii, first for the light scheme and then for the dark one. `<html>` carries the reader's choice from the server, so nothing flashes: `data-sl-theme` (preference `th`), `data-sl-scheme` (preference `dm`: 0 light, 1 dark, 2 as the device) and, inside a numbered folder, `data-sl-topic` (1 to 8, the folder's colour). For a reader led by a course it also carries `data-sl-course`, the colour family of the course's subject; where the course has material, `data-sl-material` stands there in place of `data-sl-topic`, `data-sl-tone` (1 to 8) is the tone of the tab the page stands under, and `data-sl-folder-topic` keeps the folder's colour for a change to a course without material. Switching either in the settings menu changes the attribute and stores the preference; no page is loaded.

The dark values stand twice in `css/tokens.css`, for the scheme chosen and for the device's, because CSS cannot join a selector with a media query. The class `.dark-mode` is still set on the elements that carry it, for `css/exam.css` and `css/admin.css` alone; a reader stylesheet must not use it. `test/reader-css.test.js` holds all of this without a browser.

**Adding a theme:**

1. Add `["name", "Label"]` to `themes` in `reader-themes.js`. The first entry is what a reader without a choice, or with a stored name this instance does not know, sees.
2. Write `css/theme-name.css` with the values under `html[data-sl-theme="name"]`, and the dark ones under `html[data-sl-theme="name"][data-sl-scheme="dark"]` and once more in `@media (prefers-color-scheme: dark)` for `[data-sl-scheme="system"]`. Rules for a different look of a part go below, under the same attribute, and use the variables.
   Among the values are the colour families of the subjects (`orange`, `blue`, `green`, `violet`, `pink`, `teal`; which subject has which is `exam/subject-colours.js`): for each its strong colour `--sl-course-<family>`, which carries white text, and its eight tones `--sl-course-<family>-1` to `-8`, the odd ones dark with `--sl-on-dark` as their text, the even ones light with `--sl-on-light`. `--sl-light-deep-share` and `--sl-light-wash-share` say how much of a light tone goes into its shade as text and into its tint as a ground. `test/reader-css.test.js` names a family that lacks one, a contrast below 4.5:1, two tones that look alike and one that looks like the chip of a kind; it reads `css/tokens.css`, so lay a theme's own values there first to have them measured.
3. Import it in `css/main.css` after the other reader stylesheets.
4. Run `node --test test/reader-css.test.js`, then look at a module page as well: a theme dresses the frame around it, and `css/module-base.css` keeps its content as it is.

## Naming a font in a stylesheet

A font this deployment ships is **not** called what its file is called. `getFontImports()` in `obsidian.js` walks `assets/main-fonts/` and `assets/nav-fonts/` and emits `@font-face` rules naming each family after the directory it came from and the typeface's own name:

| file | family a stylesheet has to name |
| --- | --- |
| `assets/main-fonts/FiraCode.ttf` | `"main FiraCode"` |
| `assets/nav-fonts/Inter.ttf` | `"nav Inter"` |

A stylesheet that names `FiraCode`, or `Inter`, or `Fira-Code`, matches nothing. Nothing goes wrong loudly: the browser silently falls back to its own default, which is typically a serif where a sans was meant and which differs from one reader's machine to the next. Both of those exact names were in `css/` for a long time before anybody noticed.

### One family, one typeface, several faces

A family is a typeface, not a file. The filename says which cut of it a file is, and the scanner reads that:

| file | cut |
| --- | --- |
| `Inter.ttf` | 400 upright — the regular |
| `Inter-700.ttf` | 700 upright |
| `Inter-italic.ttf` | 400 italic |
| `Inter-700italic.ttf` | 700 italic |

All four are emitted under `"main Inter"`, differing only in their `font-weight` and `font-style` descriptors, so the browser selects between them instead of deriving a bold by smearing the regular outward and an italic by shearing it. **The regular carries its descriptors explicitly.** A face declared without them defaults to 400 upright anyway — but stating it is what stops the browser treating the regular as a candidate for a 700 request once a 700 face stands beside it.

Adding a cut is putting the file in the directory. Nothing is declared beside it, so a file that is missing cannot be claimed and a file that is added is emitted. Four containers are understood — `.ttf`, `.otf`, `.woff`, `.woff2` — and where one cut ships in several, they go into one `src` smallest-first and the browser fetches only the first it understands. Everything shipped today is `.ttf` apart from OpenDyslexic3's cuts; converting the payload to `woff2` would cut it to roughly a quarter and is worth its own change, but the pipeline no longer has to be taught what those files are.

A weight that is neither 400 nor 700 is **not** composed into the family. `Lato-300.ttf` and `Lato-300italic.ttf` are there for `css/reveal-theme-moon.css`, which declares `Lato` itself at the weight a deck reads at; the page view never asks for 300. Those files are named one by one in `test/checks/deployment-surface.js`, because nothing else would notice them going missing.

### The typeface table

Two things about a shipped typeface do not follow from its files, so `obsidian.js` keeps a row per typeface beside the parse:

- **`generic`** — which generic family a chain naming it ends in. A serif behind a serif, a monospace behind a monospace; one generic applied to all of them lands the text on the wrong kind of shape.
- **`noItalic`** — that the upstream project draws no italic for it, so a page setting italic there falls to the browser's slant because that is the only thing there is. `FiraCode`, `Oswald` and `PT Sans Narrow` carry it. It is a statement about the release, not about the directory: it is what tells a missing cut apart from a cut nobody drew.
- **`cutsFromAnotherBuild`** — that the family's cuts and its regular come from different releases, because no one release publishes both. Only `OpenDyslexic3-Regular` carries it; `assets/main-fonts/SOURCES.md` says what was accepted in taking them.

Every typeface the scan finds has a row, and no row lacks a typeface. The table travels to the page through the `initFonts(...)` call the page is rendered with, because `applyAttributes()` runs in the browser and needs the generic there.

### Three rules, and the check that holds the code to them

`test/checks/legibility.js` asserts all of these:

- **Name a shipped family with its prefix.** Every name a `css/` declaration reaches for has to be a family this deployment declares — one of `getFontImports()`'s, or one a stylesheet declares itself with its own `@font-face` — a generic keyword, or one of the system faces the check names one by one. Reaching for a system face that is not on that list means adding it there, deliberately.
- **End the chain in the right generic.** A declaration naming a shipped family carries a fallback chain after it, ending in the generic *that typeface belongs to* rather than a blanket `sans-serif`. This holds for the two declarations `applyAttributes()` writes as inline styles as well, and there it matters most: an inline style outranks every stylesheet, so that chain is the only fallback the text has.
- **Ship the cut, or record that it does not exist.** Every family the renderer declares has a 700 face and an italic face, unless its row says upstream drew none. And every file is read out of its own `OS/2` table and held against the cut its name claims, because a `-700` that is really the regular under a new name is invisible in a listing and is the mistake most likely to be made while fetching three dozen files by hand.

### The reader's own two fonts

Two of the reader's preferences arrive as inline styles rather than as stylesheet rules — `applyAttributes()` in `obsidian-page.js` writes the chosen text size and main font onto `#markdown-content`, and the chosen navigation font onto every `.nav-font` element. An inline style beats any stylesheet rule, so a rule meant to reach content the reader has sized has to be relative (`em`) rather than absolute.

**A reader's font choice is stored by name**, under `tf` (main) and `ntf` (navigation). It used to be stored as a position in `mainFontsArray`/`navFontsArray`, which were filled in `fs.readdirSync()` order and never sorted — so adding a file to either directory could move the entries already in it and silently change the font every reader had chosen. The arrays are sorted now, and sorting *is itself* such a reordering, which is why the stored value had to stop being a position at all.

`LEGACY_FONT_ORDER` in `obsidian-page.js` exists only to read the values stored before that. It is the order the running instances enumerated their two directories in, captured from their `initFonts(...)` call before any file was added; a reader who has only the old numeric `t`/`nt` is read through it once, and `tf`/`ntf` are written back beside the numbers the next time they change any preference at all. It is dead weight once the stored values have turned over, and removable then — together with `t` and `nt`, which are kept meanwhile because they are what a rollback of this would read.

**The deployment nominates the two typefaces a reader who has chosen none reads in**, as `defaultTypefaces` in `obsidian.js`, beside the `typefaces` table: `Open Sans` for prose and `Inter` for the page's chrome. Named, not numbered — the default used to be two positions in `init()` (`t: a.t ?? 2`, `nt: a.nt ?? 1`), which meant it moved whenever the shipped set changed and said nothing about why either face was chosen. The two are separate nominations because a paragraph is read across and wants a face drawn for running text, while the bar, the navigation column and the menu are read at and want a user-interface face.

So `chosenTypeface()` resolves in this order: the stored name if the picker still offers it, then the stored *number* through `LEGACY_FONT_ORDER`, then the nomination, and only then the first typeface the picker offers. That last step is for a fork that removes a font without touching the nomination; `test/checks/legibility.js` holds each nomination to a typeface its picker actually offers, because a nomination nobody offers is fallen past in silence.

A number is read as a number and only as a number. Some stored preferences hold their position as a string (`"7"` rather than `7`), and those are *not* migrated: a string here is as likely to be the name of a font this deployment no longer ships as a position, and guessing between them would write the wrong typeface back as the reader's settled choice. They fall to the nomination instead.

Changing either nomination changes what an unconfigured reader sees, and nothing else — a reader who has chosen a font keeps it. Clearing a reader's stored preference, by removing the `config` user attribute, is what puts them back on the nomination.

## Searching the corpus

The search field beside the navigation tree, the two passes behind `GET /search?q=…` and the keys the result list answers to have a page of their own: [search function](docs-search.md). It is where the rule the whole thing rests on is written down — the index proposes, the file decides — together with the diagrams of a query and of what one candidate file goes through.

What a developer working here needs to keep in mind is the shorter half of it:

- Nothing in the search restates a permission rule. It reaches `resolveFileVisibility` and `hasSomeRoles`, the same two the rendered page reaches. A rule that would have to be repeated here is a rule that belongs in `filterForbiddenSegments` instead.
- `filterForbiddenSegments` hands the surviving passages back as a **list**, and the search matches inside each of them separately. Anything new that comes to need filtered Markdown should take the list too: joining first is what would let a match be reported across the place a hidden block was removed.
- An answer carries its results and nothing else — no total taken before filtering, no "N more", no marker where something was withheld, and no completion or suggestion. Each of those is a channel, and `openspec/specs/corpus-search/spec.md` holds the scenario for it.
- `test/checks/search.js` and `test/checks/search-keyboard.js` run as part of `npm test` and hold the code to all of the above, staleness cases included.
