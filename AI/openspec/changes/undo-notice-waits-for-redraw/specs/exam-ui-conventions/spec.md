## MODIFIED Requirements

### Requirement: An action that can be taken back offers Undo

After an action of the first tier the page SHALL show a notice that says what was done and offers Undo. The notice SHALL stay for eight seconds, and longer while it has the pointer or the focus. It SHALL be announced to assistive technology without taking the focus. Undo SHALL restore the state before the action, including everything the action removed with it. Only the person who did the action SHALL be able to undo it, once. An undo that is no longer possible, because the time has passed or the data has changed since, SHALL be refused with the reason and SHALL change nothing. Once Undo is chosen, its button SHALL no longer act, and the notice SHALL stay until the page shows the restored state; only then SHALL it disappear.

#### Scenario: Undoing a removed question

- **WHEN** a teacher removes the second of five questions, with weight 3, from a test nobody has begun and chooses Undo
- **THEN** the test holds five questions again, the restored one in second place with weight 3

#### Scenario: The test has begun

- **WHEN** a teacher removes a question, the first student starts the test, and the teacher then chooses Undo
- **THEN** the undo is refused with the reason, and the test stays as it is

#### Scenario: Reading the notice

- **WHEN** a teacher keeps the pointer on the notice for twenty seconds
- **THEN** the notice is still there and Undo still works

#### Scenario: The notice goes once the page is restored

- **WHEN** a teacher pushes the lessons of a lesson plan on by one lesson and chooses Undo, and the page needs a moment to load the restored plan
- **THEN** the notice stays, without a working Undo, until the plan shows the lessons as before; then it disappears, and a lesson's menu opened after that stays open
