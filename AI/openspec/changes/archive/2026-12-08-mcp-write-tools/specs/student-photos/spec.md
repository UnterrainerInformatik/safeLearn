## ADDED Requirements

### Requirement: Photos can be imported through a one-time upload for MCP

Besides the import page, the module SHALL accept a WebUntis export through an import started over MCP (`mcp-photo-import`). Such an import SHALL be bound to the person who started it, SHALL be usable for one upload within 15 minutes, and SHALL be authorized by its random token alone. The uploaded file SHALL go through the same checks per photo (format, at most 600 px, at most 256 KB) and the same matching as the import page. Nothing SHALL be stored before the person who started the import confirms it; an ambiguous photo SHALL be stored only for the person chosen for it, an unmatched or failed one never. The held import SHALL be discarded after confirmation, on discard, or when it expires, and SHALL never be written into the corpus.

#### Scenario: Upload and confirm

- **WHEN** an admin holding `student-images` starts an import, uploads an export of 5AHIF in which every photo matches, and confirms
- **THEN** one photo per student is stored, the same as through the import page

#### Scenario: Token used twice

- **WHEN** a second upload is sent to the same upload URL
- **THEN** it is refused and the first upload's import stays as it was

#### Scenario: An oversized photo

- **WHEN** an export holds one photo of 400 KB among valid ones
- **THEN** that photo is counted as failed and the others are matched as usual
