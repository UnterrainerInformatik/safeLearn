## Purpose

Defines where a signed-in reader's preferences and last visited page are kept on an instance with an identity provider. With the exam module running they are kept in the module's database. Without it they stay in the identity provider's account. This spec also covers the one-time copy between the two and how a failure of the store is settled.

## ADDED Requirements

### Requirement: With the exam module running, a reader's preferences live in the module's database

On an instance with an identity provider whose exam module is running, a signed-in reader's preference block and last visited page SHALL be stored in the module's database under the reader's directory username, and SHALL be read from there for every request that needs them. The identity provider's account SHALL then be neither read nor written for them. On an instance whose exam module is switched off or failed to start, the identity provider's account SHALL remain the store, as before. Without an identity provider the reader's browser SHALL remain the store (`anonymous-publishing`).

#### Scenario: A toggle is stored in the database

- **WHEN** a teacher on an instance with the module running switches the teacher view off
- **THEN** the change is stored in the module's database, the identity provider's account is not written, and the next page the teacher opens is the student view

#### Scenario: Start with the last visited page

- **WHEN** a reader with "start with the last visited page" on opens the instance's root after having read a page, on an instance with the module running
- **THEN** they are sent to that page

#### Scenario: The module is switched off

- **WHEN** the same instance runs with the module switched off
- **THEN** preferences are read from and written to the identity provider's account, as before this change

#### Scenario: A re-imported account

- **WHEN** a reader's federated account is deleted and imported again under a new account id but the same username, on an instance with the module running
- **THEN** the reader keeps their preferences and last visited page

### Requirement: A reader's stored settings are carried over once

When the database store reads a username for which it holds no row, it SHALL copy that reader's preference block and last visited page from the identity provider's account into a new row once, and SHALL read the row from then on. If the account holds neither, the row SHALL be created empty, and the reader SHALL be shown the default preferences. The copy SHALL NOT change or delete anything in the identity provider's account. If the account cannot be read during the copy, no row SHALL be created, that request SHALL be settled on the default preferences, and the copy SHALL be tried again on a later request.

#### Scenario: First page after the switch

- **WHEN** a teacher whose account holds the exam view on opens their first page after the instance switched to the database store
- **THEN** that page is rendered with the exam view on, and their row in the database holds the copied block

#### Scenario: The account is left as it was

- **WHEN** the copy has been made and the reader then changes a preference
- **THEN** the change is stored in the database only, and the attribute in the identity provider's account keeps the value it had on the day of the copy

#### Scenario: The account cannot be read during the copy

- **WHEN** the identity provider does not answer while a reader without a row opens a page
- **THEN** the page is rendered against the default preferences, no row is created, and the copy is made on a later request that can read the account

### Requirement: The database store adds no identity-provider lookup

With the database store, resolving a request's evaluation context SHALL NOT query the identity provider for preferences, apart from the one-time copy of a reader who has no row yet. Remembering the last visited page SHALL NOT write to the identity provider. A preference written by one request SHALL NOT be undone by the last visited page that another request of the same reader stores afterwards.

#### Scenario: A page view of a reader with a row

- **WHEN** a reader whose row exists opens a page that evaluates gated content
- **THEN** the identity provider is not queried for that request

#### Scenario: A page and a toggle overlap

- **WHEN** a reader switches a view on while a page they requested before is still being rendered, and that page's last visited page is stored after the switch
- **THEN** the stored preference block is the new one, and the last visited page is the page's

### Requirement: A failing database store is settled like a failed lookup

When the database store cannot be read during a request, that request SHALL be settled on the default preferences for its whole duration, and the failure SHALL be logged once. The roles of the session SHALL be unaffected. When a preference write fails, the write SHALL be answered as not stored, and the preferences in force SHALL stay as they were. The instance SHALL NOT fall back to the identity provider's account for that request.

#### Scenario: The database cannot be read

- **WHEN** the database store fails while a teacher opens a page gated by the teacher view
- **THEN** the page is rendered against the default preferences and served, and the failure is logged once

#### Scenario: A write fails

- **WHEN** storing a toggle fails
- **THEN** the page is told the preference was not stored, and the identity provider's account is not written instead
