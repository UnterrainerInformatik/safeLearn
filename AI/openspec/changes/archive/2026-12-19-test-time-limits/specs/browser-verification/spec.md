## MODIFIED Requirements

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
