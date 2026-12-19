# browser-verification Specification

## Purpose

Defines how a change to SafeLearn is verified in a real browser: how the application under test is brought up, how a verification run authenticates as a chosen role against the public demo realm, and what guarantees the harness gives its callers — reproducible runs, honest failures, and no credentials of real users or of this deployment anywhere in the repository.

## Requirements

### Requirement: A verification run yields an authenticated browser page

The harness SHALL hand a caller a browser page that has completed the Keycloak login and is displaying authenticated application content, for a role the caller names. Reaching the login form, an error page, or an unauthenticated redirect SHALL NOT be reported as success.

#### Scenario: Session requested for a known role

- **WHEN** a verification run asks the harness for a session as `student` or as `teacher`
- **THEN** the returned page has passed through the OIDC flow and is showing application content
- **AND** the session carries the roles of that account, so role-dependent content can be asserted on

#### Scenario: Login does not complete

- **WHEN** the credentials are rejected, the login form does not appear, or the flow ends anywhere other than authenticated application content
- **THEN** the harness fails the run with a message naming the role and the URL the flow stopped at
- **AND** it does not return a page that a caller could mistake for a logged-in one

#### Scenario: Two roles in one run

- **WHEN** a run obtains a `student` session and a `teacher` session
- **THEN** neither session sees the other's cookies, storage or preferences
- **AND** the order in which they are obtained does not change what either one sees

### Requirement: The application under test is the local working tree

Verification SHALL exercise the code in the working directory, so that a change being made is the change being verified. The harness SHALL ensure the application is reachable before it drives a browser at it, and SHALL NOT silently fall back to a deployed instance.

#### Scenario: No server is running

- **WHEN** a verification run starts and nothing is listening on the configured application port
- **THEN** the harness starts the application from the working tree
- **AND** waits until it answers requests before opening a browser
- **AND** stops that application again when the run ends, whether the run passed or failed

#### Scenario: A server is already running

- **WHEN** a verification run starts and the configured application port is already serving SafeLearn
- **THEN** the harness uses that instance instead of starting a second one
- **AND** leaves it running when the run ends

#### Scenario: The application never becomes reachable

- **WHEN** the application does not answer within the harness's startup timeout
- **THEN** the run fails with the application's own startup output included in the failure
- **AND** no browser is opened

### Requirement: Authentication uses only public demo credentials

The harness SHALL authenticate exclusively against the publicly documented demo accounts of the demo realm, and SHALL NOT read, store or transmit the data of any real user. No credential introduced by this capability SHALL be committed to the repository.

#### Scenario: Default configuration

- **WHEN** the harness runs without any environment configuration
- **THEN** it authenticates against the demo realm with the demo accounts documented in `README.md`
- **AND** those accounts are the only ones it will use by default

#### Scenario: Pointing the harness elsewhere

- **WHEN** an operator supplies a different identity provider, realm, account or password through environment variables
- **THEN** the harness uses those values without any file in the repository being edited

#### Scenario: Credentials in version control

- **WHEN** the change is complete
- **THEN** no client secret, password or account name introduced by this capability exists in a tracked file other than the demo values already published in `README.md`
- **AND** anything the harness writes while running is excluded from version control

### Requirement: A verification run is repeatable and self-contained

Running the verification twice in a row SHALL produce the same result, and a run SHALL NOT leave behind state that changes the outcome of the next one. This includes preferences the application stores server-side per user.

#### Scenario: Consecutive runs

- **WHEN** the verification is run twice with no change to the working tree in between
- **THEN** both runs report the same result

#### Scenario: Browser state between runs

- **WHEN** a run ends, by success, failure or interruption
- **THEN** its browser profile, cookies and any downloaded files are gone or ignored by the next run

#### Scenario: A run is interrupted

- **WHEN** a run is aborted before it finishes
- **THEN** no browser process and no application process started by that run stays alive

### Requirement: Verification is a single documented command

A developer or an assistant SHALL be able to run the verification with one command from the project root, without prior knowledge of the harness, and SHALL be able to watch it run when diagnosing a failure. Next to that full run, the project SHALL offer documented commands that run part of it: the checks that need no browser and no server, the checks that do, and the checks guarding the files a change touched. Together, the partial commands SHALL NOT be able to drift away from what the full run covers.

No check, hook or test file SHALL be able to hold up a run started by one of these commands. A single check or hook that runs longer than a limit SHALL fail with its name, and the file it belongs to SHALL end once its checks are over, whatever the check left open. Checks that run side by side and make no progress at all for longer than a second, wider limit SHALL be stopped, SHALL count as failed, and the run SHALL name the test files among them that had not finished. Either way the run SHALL go on to its remaining files and groups and SHALL end with a non-zero exit code. Both limits SHALL lie well above the longest wait of the harness, so that the harness's own message about what it waited for comes first. Both SHALL be adjustable and SHALL be switchable off, for a run under a debugger; the run with a visible browser SHALL keep them.

#### Scenario: Running the verification

- **WHEN** someone runs the project's documented test command after installing dependencies
- **THEN** the verification executes and reports, per check, whether it passed or failed
- **AND** the process exit code is non-zero if any check failed

#### Scenario: Watching a failure

- **WHEN** someone needs to see what the browser is doing
- **THEN** a documented switch runs the same verification with a visible browser window
- **AND** the checks performed are otherwise identical

#### Scenario: Running only the checks without a browser

- **WHEN** someone runs the documented unit command
- **THEN** every test file of the full run that starts neither a server nor a browser runs, and no other
- **AND** the run performs no login and needs no identity provider

#### Scenario: Running only the checks with a browser

- **WHEN** someone runs the documented browser command
- **THEN** every test file of the full run that the unit command leaves out runs, and no other

#### Scenario: The two groups stay complete

- **WHEN** a test file is added to the full run
- **THEN** it belongs to exactly one of the two groups without anyone assigning it by hand
- **AND** a check fails if the two groups together differ from the full run

#### Scenario: A hook that never returns

- **WHEN** an `afterEach` of a check waits for something that never happens
- **THEN** that check fails within the limit, with its name and the reason that it timed out
- **AND** the other files of its group report their results and the browser groups still run

#### Scenario: A check leaves something open

- **WHEN** a check times out while it still holds a timer, a socket or a file watcher
- **THEN** its file ends once its checks are over, and the run does not wait for what was left open
- **AND** cleanup that a file does after its checks still completes

#### Scenario: A file hangs outside any check

- **WHEN** a test file never finishes loading, so none of its checks starts
- **THEN** its group is stopped once no check of that group has ended for the wider limit
- **AND** the run names that file as unfinished and ends with a non-zero exit code

#### Scenario: Debugging without limits

- **WHEN** someone sets the documented limits to `0`
- **THEN** no check, hook or group is stopped for its time

#### Scenario: Documentation

- **WHEN** someone reads the project documentation
- **THEN** they find how to install the harness, how to run it, which accounts it uses, and what to configure if the identity provider is not the demo one
- **AND** they find the partial commands and the convention for using them: unit and targeted checks during the work, the full run after a few changes together or after one that reaches far
- **AND** they find the two time limits, how to change or switch them off, and that a test file started by hand with `node --test` runs without them

### Requirement: The harness reports the session's effective roles

A caller SHALL be able to ask the harness which roles a session actually carries, so a check can derive what that session is allowed to see instead of hardcoding the group memberships of an account it does not own. Nothing beyond the role set and the account's identity SHALL leave the harness — tokens stay inside the browser.

#### Scenario: Reading the roles of a session

- **WHEN** a caller asks the harness for the roles of an open session
- **THEN** it receives the roles the application resolves for that session, including the ones derived from the directory and the account's own name
- **AND** the values are normalized the same way the application normalizes them, so a caller can compare them directly against a directive

#### Scenario: Tokens do not cross the boundary

- **WHEN** the harness reads the session's roles
- **THEN** no access token, refresh token or identity token is returned to the caller

### Requirement: The harness puts preferences into a known state

The application reads per-user preferences from the identity provider, and the accounts a run uses are shared. A caller SHALL be able to set the preferences a check depends on and be sure the next page it reads was rendered with them. This SHALL hold whatever the session did before: a reset after a check that switched a teacher into student view SHALL take effect as reliably as the switch did, whether the test file runs alone or after the others.

#### Scenario: Setting preferences before a check

- **WHEN** a caller sets one or more preferences on a session
- **THEN** the harness writes the full preference block, so that setting one value does not discard the others
- **AND** the next page the session loads is rendered with those values in effect

#### Scenario: Leaving student view after a check

- **WHEN** a check sets `vt: 0` on the teacher session, fetches exam pages and API endpoints in student view, and then resets the preferences
- **THEN** the reset takes effect and the next check of the describe runs as a teacher
- **AND** this holds when `test/exam.test.js` runs alone as well as within `npm test`

#### Scenario: Confirming what was applied

- **WHEN** a preference write does not take effect
- **THEN** the harness fails with a message naming the preference, the value asked for and the value in effect
- **AND** the check does not proceed to assert on a page rendered with the wrong preference

#### Scenario: Preferences are not restored

- **WHEN** a session that changed preferences ends
- **THEN** the harness leaves the account's preferences as the run left them
- **AND** the next run does not depend on them, because it sets what it needs itself

### Requirement: The harness fetches a rendered page by path and view

A content check works on rendered output, and the same source file is served in three views. A caller SHALL be able to ask for a named path in a named view and receive the rendered result without repeating navigation, view selection and the application's own reveal-on-init behavior in every check.

A page view is served hidden and is shown by its own bootstrap once the session's preferences arrive. Until then every element on it measures zero by zero, so a check cannot click one, type into one, or measure one. The harness SHALL therefore return a page that is **shown**, not merely one whose content has appeared in the DOM — otherwise each caller races the bootstrap, and a check that clicks passes or fails according to which answered first.

The wait SHALL be bounded and SHALL fail by naming what it waited for. The application's own hidden period is bounded, so a page that is never shown is a state the application recovers from; a harness that waited on it indefinitely would turn that into a run that never ends.

Where a view is revealed by something other than the page bootstrap, the harness SHALL wait on that view's own readiness rather than on the page bootstrap's.

#### Scenario: Requesting a page in a view

- **WHEN** a caller asks for a corpus path as a page, as a presentation or as a document
- **THEN** the harness navigates to it and returns once the application has rendered it
- **AND** the caller can read both the text and the structure of the result

#### Scenario: A check clicks what it was handed

- **WHEN** a caller asks for a corpus path and then clicks or types into an element of the returned page
- **THEN** that element has the size and position it will have for a reader
- **AND** the outcome does not depend on how long the session's preferences took to arrive

#### Scenario: The page does not render

- **WHEN** the requested path does not render — the application redirects away, or the content never appears
- **THEN** the harness fails with a message naming the path, the view and where the request ended up
- **AND** it does not return an empty result that a check could mistake for an empty page

#### Scenario: The page renders but is never shown

- **WHEN** the requested path renders its content but the application does not show it within the harness's bound
- **THEN** the harness fails with a message naming the path, the view, and that the page stayed hidden
- **AND** it does not return a page whose elements a check would find unclickable for a reason the failure does not explain

### Requirement: The harness reports the hosts a rendered page contacts

A caller SHALL be able to ask the harness which hosts a page reached out to while rendering, so a check can assert that a view is self-contained. The answer SHALL be taken from what the browser actually requested, not from what the page's markup names: a stylesheet can pull a further host in through an `@import` or a `url()` without any element on the page mentioning it, and a check reading markup alone would report such a page as clean.

#### Scenario: Reading the hosts a page contacted

- **WHEN** a caller loads a page through the harness and asks which hosts it contacted
- **THEN** it receives every host the browser issued a request to while rendering that page, each with the address that caused it
- **AND** requests a loaded stylesheet issued are included, not only those written as an element's `href` or `src`

#### Scenario: A page that reaches a third party

- **WHEN** a rendered page causes a request to a host other than the application under test
- **THEN** that host appears in the answer whether the request succeeded, failed or was refused
- **AND** a check can therefore fail on it without depending on the third party being reachable

#### Scenario: The identity provider

- **WHEN** a caller asks which hosts a page contacted
- **THEN** the identity provider is distinguishable from other external hosts, since authentication legitimately leaves the deployment while content must not

### Requirement: A run does not multiply authentications

Every login is a real round-trip against a public identity provider shared with other users. The number of logins a run performs SHALL follow from the roles the checks need, not from how the checks are distributed across files, and not from whether all of the content suite runs or only a selection of it.

#### Scenario: A suite of several check files

- **WHEN** the verification runs a suite spread over several files
- **THEN** the number of logins stays proportional to the roles the checks need
- **AND** splitting existing checks into more files does not increase it

#### Scenario: A selection of the content suite

- **WHEN** only some modules of the content suite run
- **THEN** they log in at most once per role they use, plus the sessions of their own that the selected modules are known to need
- **AND** the run still asserts this, so a selected run that logs in more often fails just as a full run would

#### Scenario: Reporting the cost

- **WHEN** a run finishes
- **THEN** how long it took is visible in its output, so a change that makes it slower is noticed

### Requirement: A run proves the instance both without and with the exam module

The verification SHALL run the existing checks against the instance with the exam module switched off, and the module's checks against an instance with it switched on. With the module on, the instance SHALL use a database created for that run in a temporary location and removed when the run ends, by success, failure or interruption. No run SHALL read or write a database it did not create.

#### Scenario: Module off

- **WHEN** the verification starts the instance without `EXAM_MODULE`
- **THEN** every existing check passes as before
- **AND** a request to a path under `/exam/` is answered as a path with nothing behind it

#### Scenario: Module on

- **WHEN** the verification starts the instance with `EXAM_MODULE=on`
- **THEN** the instance's database lives in a location created for this run
- **AND** after the run that location is gone

#### Scenario: Consecutive runs with the module

- **WHEN** the module checks run twice in a row with no change to the working tree in between
- **THEN** both runs report the same result, because neither sees records the other wrote

### Requirement: A verification run can target an instance without an identity provider

The harness SHALL be able to start the application from the working tree without an identity provider and with reader roles the caller names, and SHALL hand the caller a browser page showing application content without passing through any login. Such a run SHALL NOT contact the identity provider and SHALL NOT need its credentials. It SHALL be part of the single documented verification command, alongside the runs with the identity provider, so that neither mode can break unnoticed. A page that shows a login form or an error page SHALL NOT be reported as success.

#### Scenario: No reader roles

- **WHEN** a run starts the application with `AUTH=none` and no reader roles and reads the test corpus
- **THEN** every block and every file the corpus restricts is absent from what it is shown
- **AND** every unrestricted page is reachable without a login

#### Scenario: Teacher as reader role

- **WHEN** a run starts the application with `AUTH=none` and `READER_ROLES=teacher`
- **THEN** the teacher-only content of the test corpus is shown
- **AND** switching the teacher view off through the page's own toggle hides it again on the next page

#### Scenario: A forged preference cookie against the identity provider

- **WHEN** a run with the identity provider takes a `teacher` session whose stored exam view is off, adds the preference cookie of the mode without an identity provider with the exam view on, and renders the exam/practice page
- **THEN** the run asserts that the practice variant is shown, and that the session's stored preferences are unchanged afterwards

#### Scenario: Refused combinations

- **WHEN** a run starts the application with `AUTH=none` and `EXAM_MODULE=on`, or with neither `AUTH=none` nor an identity-provider configuration
- **THEN** the application terminates without serving, and the run asserts on that rather than reporting a reachable server

### Requirement: A browser check does not depend on the rendering timing of the page

A browser check SHALL reach the same verdict whether the page it drives renders quickly or slowly. An action on an element SHALL wait until the element is attached, visible and no longer moving, and SHALL be retried when the element is replaced before the action lands. An assertion on a state the page reaches asynchronously SHALL wait, within a bounded timeout, for that state before it is judged. A red check is therefore evidence against the working tree, not a reason to re-run.

#### Scenario: The page redraws the element right after loading

- **WHEN** a check clicks an element that the client script replaces or moves shortly after the page has loaded
- **THEN** the click lands on the element as it is after the redraw
- **AND** the check does not fail with an element that is detached, not clickable or not an element

#### Scenario: The asserted state arrives late

- **WHEN** a check asserts a state the page reaches only after a request, a toggle or a layout pass
- **THEN** the check waits for that state up to its timeout and passes once it is reached
- **AND** if the state is never reached, the check fails with a message naming the expected and the last observed state

#### Scenario: The element never becomes actionable

- **WHEN** the element a check acts on never appears, never becomes visible or never stops moving
- **THEN** the check fails within a bounded time with a message naming the element
- **AND** it does not wait for the whole suite's timeout

#### Scenario: The check navigates to a page the client script fills

- **WHEN** a check navigates to a page whose content the client script fetches, renders or reveals after the document has loaded, and then reads or acts on that content
- **THEN** it waits until the content it reads or acts on is present and shown before it reads or acts
- **AND** a page that never gets there fails the check with a message naming the path and what was missing, not with the timeout of a later click

#### Scenario: Consecutive runs of the exam checks

- **WHEN** the exam browser checks are run several times in a row with no change to the working tree
- **THEN** every run is green without a repeated test

#### Scenario: A new check clicks directly

- **WHEN** a browser check clicks through the page's direct click call instead of the harness's waiting action
- **THEN** the test suite fails and names the file and line

### Requirement: A failing browser check leaves evidence

When a browser check fails, the run SHALL keep enough of the browser's state at the moment of failure to tell whether the page was wrong or the check was early, without reproducing the failure. The evidence SHALL stay on the machine that ran the check and SHALL NOT enter version control.

#### Scenario: A browser check fails

- **WHEN** a check that drives a browser page fails, by a failed assertion, a timeout or an error
- **THEN** the run keeps, per open session of that check, the page's URL, a screenshot, the page's document and the console errors the page logged
- **AND** the failure output names the check and where its evidence lies

#### Scenario: A check passes

- **WHEN** a check passes
- **THEN** no evidence is kept for it
- **AND** a run that passes completely leaves no evidence behind

#### Scenario: Evidence and version control

- **WHEN** a run has kept evidence
- **THEN** that evidence lies in a location the repository ignores
- **AND** the next run replaces the evidence of the previous one, so what lies there belongs to the last run

#### Scenario: Evidence contains only demo data

- **WHEN** evidence is kept
- **THEN** it contains only what the demo accounts and the run's own records show, and no token or password

### Requirement: A group of browser checks runs on its own

Every group of checks in a browser test file SHALL set up or look up what it depends on itself, so that it reaches the same verdict whether it runs after the groups before it or alone. Re-running a single red check by its name SHALL therefore run that check, not cancel it.

#### Scenario: Running one check by name

- **WHEN** someone runs a browser test file with a name filter that matches a single check
- **THEN** the setup of that check's group completes and the check runs
- **AND** the check reaches the same verdict as in a run of the whole file

#### Scenario: Running one group

- **WHEN** a group of checks of `test/exam.test.js` runs without the groups before it
- **THEN** it passes exactly when it passes within the whole file

#### Scenario: A group needs records of another group

- **WHEN** a group depends on a record, such as a class, a course or a question, that another group creates
- **THEN** it creates or finds that record in its own setup instead of assuming the other group ran
