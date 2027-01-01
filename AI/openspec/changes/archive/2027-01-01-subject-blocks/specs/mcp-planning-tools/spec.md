## ADDED Requirements

### Requirement: Offered blocks and the choice of blocks over MCP

The reads SHALL say what `subject-blocks` holds:

- `get_curriculum` SHALL carry on each block `offered`, and for the line shown `used`, whether that line uses the block. For an offered block `grade` and `semester` SHALL be what it is meant for, and for a line that takes it in another place the answer SHALL also name that place. The answer SHALL carry `missing`: the competences of the line shown that no block it uses covers, each with its label and the blocks that cover it and are not used, each with `reason` (`left` or `notTaken`). With `grade`, the blocks SHALL be those of that grade, offered ones included.
- `get_class_curriculum` SHALL carry the same on each block for the layer shown, SHALL list per subject the offered blocks that layer does not take, and SHALL list the blocks the layer uses that need a block it does not use. With `curriculumId` it SHALL carry `missing` as above.
- Every tool that lists the blocks, the items or the planned graded work of a curriculum for a course SHALL list those of the blocks the course's class uses, as the lesson log's panel does.

Tools that change data SHALL do what the pages do, with the rights and refusals of `subject-blocks`:

- `create_block` SHALL add an offered block to a curriculum, with a title and the grade and semester it is meant for, and SHALL be open to every teacher.
- `update_block` SHALL change the title, the grade and semester an offered block is meant for, or both, for every teacher. With `offered` it SHALL move a block into or out of the school's standard and SHALL then be open to a session acting as an admin alone; out of the standard it SHALL answer, without `confirm`, the lines and classes that would stop teaching the block and SHALL change nothing.
- `delete_block` SHALL remove an offered block that no line and no class takes, and SHALL refuse with the lines and classes that take it. It SHALL refuse a block of the school's standard.
- `set_line_block` and `set_class_block` SHALL take `use`: `true` SHALL take an offered block, in the grade and semester sent or else where it is meant for, and SHALL teach a block left out again; `false` SHALL give an offered block back and SHALL leave a block of the school's standard out. The answer SHALL say whether the layer then uses the block, the competences missing by the call, and the needs it leaves open. `set_class_block` SHALL cut a class loose that still follows a line and SHALL say so.

The tool that writes a curriculum as a whole SHALL take and return `offered` on each block: left out, an existing block SHALL stay what it is and a new block SHALL stand in the school's standard. From a teacher who is not an admin it SHALL accept a new offered block and a changed title or place of an offered block, and SHALL go on refusing every change of a block of the school's standard and every change of `offered` on an existing block, naming the blocks. A block that is sent no more SHALL be removed with the refusals of `delete_block` for an offered one.

Each write SHALL be recorded with its author and listed among the tools that change data. `delete_block` SHALL be listed among the tools that cannot be undone, and so SHALL `update_block` with `offered` and `confirm`. The descriptions SHALL say that an offered block is every teacher's and the school's standard the admin's, and that `use` for a class that follows a line cuts the class loose.

#### Scenario: Reading a line

- **WHEN** a teacher's client calls `get_curriculum` for `WMC` with the line `Maier`, which leaves `Docker` out and takes `Podman`
- **THEN** `Docker` carries `used: false`, `Podman` carries `offered: true` and `used: true`, and `missing` lists `4.1.4` with `Docker` and the reason `left`

#### Scenario: A teacher adds Podman

- **WHEN** a teacher has agreed and the client calls `create_block` for `WMC` with `Podman`, grade 4 and the first semester
- **THEN** `Podman` is an offered block of `WMC`

#### Scenario: Taking it for a line

- **WHEN** an owner of `Maier` has agreed and the client calls `set_line_block` for `Podman` with `use: true`
- **THEN** `Maier` teaches `Podman` in `4 WS`, and the answer says that `Maier` uses it

#### Scenario: Leaving out for a class

- **WHEN** the teacher of `WMC` in `4BHIF` has agreed and the client calls `set_class_block` for `Kubernetes` with `use: false`
- **THEN** `4BHIF` is not taught `Kubernetes`, and the answer says that the call cut the class loose and names the competences missing by it

#### Scenario: Deleting a block that is taken

- **WHEN** a client calls `delete_block` for `Podman`, which `Maier` takes
- **THEN** it is refused and names `Maier`

#### Scenario: Out of the standard without confirm

- **WHEN** an admin's client calls `update_block` for `Kubernetes` with `offered: true`
- **THEN** the answer names the lines and classes that would stop teaching it, and nothing is stored

#### Scenario: A teacher and the standard

- **WHEN** a teacher who is not an admin calls `update_block` for `Docker` with a new title, or for `Podman` with `offered: false`
- **THEN** each is refused as the admin's

#### Scenario: The whole write of a teacher

- **WHEN** a teacher who is not an admin calls the writing tool for `WMC` with the blocks as they are and a new block `Bun` with `offered: true`
- **THEN** `Bun` is stored as an offered block, and the blocks of the school's standard are unchanged
