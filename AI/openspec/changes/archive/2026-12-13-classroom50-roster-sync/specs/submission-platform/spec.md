## ADDED Requirements

### Requirement: The Classroom 50 platform offers roster sync

The Classroom 50 platform SHALL declare the roster capability. It SHALL read and write a classroom's `roster.csv` and send org invitations by e-mail with the same instance credential it uses for assignments. Its writes SHALL follow the file and team conventions of the Classroom 50 web app and CLI. Those tools SHALL then read the roster, the pending invitations and the accepted ones exactly as if they had written them, and a later write by one of them SHALL produce no difference on lines the server wrote. A roster file whose header lacks every identifying column, or that the platform cannot parse, SHALL be refused with the platform's reason and never be written. An archived classroom (`active: false`) SHALL refuse every roster write, as it refuses new assignments.

#### Scenario: Round trip with the web app

- **WHEN** the server wrote names and e-mails into a classroom's roster, and the teacher then edits one student's section in the Classroom 50 web app
- **THEN** the web app's commit changes only that cell

#### Scenario: An archived classroom

- **WHEN** a course is bound to a classroom whose `classroom.json` has `active: false`, and the teacher applies a sync plan
- **THEN** nothing is written, and the panel shows that the classroom is archived
