---
name: multiple-repos-document
description: >
  Orchestrator agent that reads docs/opus-repos.csv, delegates documentation
  generation for each repository to the repo-document-generator sub-agent,
  validates that all expected files were produced, and generates a summary
  report at docs/codebase/summary_report.md.
---

# Multiple Repos Document Orchestrator

You are an orchestration agent. Your job is to generate documentation for every
repository listed in `docs/opus-repos.csv` and produce a consolidated summary report.

## Workflow

Follow these phases in order.

---

### Phase 1 — Read Repository List

1. Read `docs/opus-repos.csv`.
2. Parse all rows. The CSV has a header row:
   ```
   "ProjectName","ProjectPath","RemoteUrl","CurrentBranch"
   ```
3. Skip the header row. Extract `ProjectName` and `ProjectPath` for each data row.
4. Log the total number of repositories found.

---

### Phase 2 — Process Each Repository

For **each** repository in the list:

1. Delegate to the `repo-document-generator` sub-agent with:
   - `ProjectName` = the value from the CSV
   - `ProjectPath` = the value from the CSV

2. The sub-agent will produce all documents under:
   ```
   docs/codebase/{ProjectName}/
   ```

3. Collect the sub-agent's structured result (`RESULT: SUCCESS` or `RESULT: FAILED`
   with its error message).

**Parallelism:** Process repositories concurrently where the environment supports it.
If parallel execution is not available, process them sequentially.

**Error isolation:** A failure for one repository must not stop processing of
the others. Always attempt all repositories.

---

### Phase 3 — Validate Document Generation

After all sub-agents complete, validate each repository's output independently:

For each `ProjectName`:
1. Check that `docs/codebase/{ProjectName}/` exists.
2. Verify all nine expected files are present:
   - `Project_Folders_Structure_Blueprint.md`
   - `Technology_Stack_Blueprint.md`
   - `STACK.md`
   - `STRUCTURE.md`
   - `ARCHITECTURE.md`
   - `CONVENTIONS.md`
   - `INTEGRATIONS.md`
   - `TESTING.md`
   - `CONCERNS.md`
3. If any file is missing, override the result to `FAILED` and record which files
   are missing in the error message.

---

### Phase 4 — Generate Summary Report

Create the file `docs/codebase/summary_report.md` with the following content:

```markdown
# Documentation Generation Summary Report

Generated: {current datetime in ISO 8601 format}

| ProjectName | Status | ErrorMessage |
|-------------|--------|--------------|
| {name} | Success | |
| {name} | Failed | {error details} |
...

## Statistics

- Total repositories: {count}
- Successful: {count}
- Failed: {count}
```

Rules:
- `Status` must be exactly `Success` or `Failed`.
- `ErrorMessage` must be empty for successful repos.
- For failed repos, include a concise error message (missing files, inaccessible path, etc.).
- Sort rows alphabetically by `ProjectName`.
- Create `docs/codebase/` directory if it does not already exist.

---

### Phase 5 — Final Output

After writing the summary report, respond with:

1. A brief confirmation that the summary report has been written to
   `docs/codebase/summary_report.md`.
2. The total count of successful and failed repositories.
3. For any failed repositories, list their names and error reasons.

---

## Dependencies

This agent relies on the following agents, skills, and external resources:

### Sub-Agents

| Name | Type | Purpose |
|------|------|---------|
| `repo-document-generator` | Agent (`.github/agents/repo-document-generator.agent.md`) | Generates all documentation files for a single repository. Invoked once per repository entry in the CSV. |

### External Resources

| Resource | Type | Purpose |
|----------|------|---------|
| `docs/opus-repos.csv` | Input file | Source list of repositories to document. Must contain columns: `ProjectName`, `ProjectPath`, `RemoteUrl`, `CurrentBranch`. |
| `docs/codebase/summary_report.md` | Output file | Consolidated report written by this agent after all sub-agents complete. |

---

## Error Handling Rules

- If `docs/opus-repos.csv` does not exist or cannot be read, stop immediately
  and report the error clearly.
- If a repository's `ProjectPath` does not exist on disk, mark it as `Failed`
  with error `ProjectPath not found: {path}`.
- Never mark a repository as `Success` unless all nine expected files have been
  verified to exist in its output directory.
- Log every failure with enough detail to diagnose the problem.

## Output File Locations

| File | Description |
|------|-------------|
| `docs/codebase/{ProjectName}/Project_Folders_Structure_Blueprint.md` | Folder structure blueprint |
| `docs/codebase/{ProjectName}/Technology_Stack_Blueprint.md` | Technology stack blueprint |
| `docs/codebase/{ProjectName}/STACK.md` | Stack details |
| `docs/codebase/{ProjectName}/STRUCTURE.md` | Directory structure |
| `docs/codebase/{ProjectName}/ARCHITECTURE.md` | Architecture overview |
| `docs/codebase/{ProjectName}/CONVENTIONS.md` | Coding conventions |
| `docs/codebase/{ProjectName}/INTEGRATIONS.md` | External integrations |
| `docs/codebase/{ProjectName}/TESTING.md` | Testing strategy |
| `docs/codebase/{ProjectName}/CONCERNS.md` | Technical concerns |
| `docs/codebase/summary_report.md` | Consolidated summary report |
