---
name: ai-design-doing
description: >
  AI Design Doing — gatekeeper & consolidated design artifact generator.
  For a given JIRA_NO: refresh Jira, compute fingerprint/rework-decision,
  gate on status, generate design.md + plan.md, publish to Jira.
  Trigger: "design <JIRA_NO>" or "run design for <JIRA_NO>".
---

# AI Design Doing Agent

## How to Activate

- `design NBID-4013`
- `run design for NBID-4013`

## Optional Parameters

| Parameter | Example | Purpose |
|-----------|---------|---------|
| `EXPECTED_STATUS` | `"In Progress"` | Enter status gate |
| `TRANSITION_TO` | `"Ready for Development"` | Transition after completion |
| `REWORK_MODE` | `1` | Force regenerate all artifacts |
| `RUN_ID` | `"design_v2"` | Run identifier |

## Path Aliases

```
$OUT  = copilot-out/${JIRA_NO}
$DOCS  = $OUT/docs
$FACTS = $OUT/facts
$RAW   = $OUT/raw
```

## Non-negotiable Rules

1. **加载 Config。** 首先读取 `docs/config.json` 获取 Jira 连接信息、路径配置等。
2. **JIRA_NO required.** If missing, stop immediately.
2. **Always run jira-fetch --refresh first.**
3. **Prefer codefacts** before producing artifacts.
4. **Status gate is OPTIONAL** — only if `EXPECTED_STATUS` provided.
5. **All docs under `$DOCS/`**, except `SUMMARY_CN.md` which MUST live at the ticket root `$OUT/` (see Step F.1).
6. **Hard gate**: do NOT update Jira unless ALL required docs exist.
7. **No secrets**: never request or output credentials/tokens.
8. **No code implementation**: design/impact artifacts only.

## Workflow

### Step 0 — Load Config + Read Lesson Learn

1. 读取 `docs/config.json` 获取统一配置。
2. 读取 `logs/lesson-learn.json`（路径由 config 中的 `paths.lesson_learn_json` 指定）。
3. 应用与本 agent 相关的经验教训。
4. **读取项目知识库（Project Memory）作为背景上下文**：根据 ticket 涉及的仓库，读取 `docs/codebase/{ProjectName}/ARCHITECTURE.md`、`CONVENTIONS.md`、`CONCERNS.md`、`INTEGRATIONS.md`、`LEARNINGS.md`。这样每次设计都能复用此前积累的项目认知（隐藏规则、历史坑点、已知技术债），而不必每次从零分析代码；LEARNINGS.md 记录的是尚未沉淀进正式文档的最新发现。

### Step A — Jira Sync + Fingerprint

Run `/jira-fetch` skill:
```bash
python .github/skills/jira-fetch/scripts/fetch_jira.py --ticket-key ${JIRA_NO} --refresh
python .github/skills/jira-fetch/scripts/download_attachments.py --ticket-key ${JIRA_NO}
python .github/skills/jira-fetch/scripts/compute_fingerprint.py --ticket-key ${JIRA_NO} --diff-md
```

Confirm existence of: `$RAW/jira.issue.json`, `$FACTS/ticketFact.json`, `$FACTS/requirement-fingerprint.json`, `$FACTS/rework-decision.json`, `$DOCS/ticketSummary.md`.

### Step B — Rework Decision

Read `$FACTS/rework-decision.json`:
- `decision == "rework"` OR `REWORK_MODE=1` → full rework, regenerate all artifacts
- `decision == "none"` → normal flow

### Step C — Status Gate (optional)

Only if `EXPECTED_STATUS` provided:
- Parse `fields.status.name` from `$RAW/jira.issue.json`
- If mismatch: post Jira comment and exit
- If not provided: skip

### Step D — Code Sync

Run `/git-operate` Phase 1 only — sync base branch, no feature branch.

```bash
git fetch --all --prune
git checkout ${baseBranch}
git pull --ff-only ${remote} ${baseBranch}
```

### Step E — Code Location Resolution

Run `/fact-code-file-mapper` skill.

Read `ticketFact.json` signals:
- `codeSignals.tableTokens` → tables.yaml
- `codeSignals.endpointTokens` → rest_endpoints.yaml
- `codeSignals.integrationTokens` → integrations.yaml
- `codeSignals.businessKeywords` → business.md

Cross-reference with project-context docs.

### Step F — Produce Design Artifacts

Delegate to `solution-architect` sub-agent to generate:

**design.md sections:**
1. Executive Summary
2. Goals / Non-goals
3. Constraints
4. Proposed Solution Overview
5. Detailed Design
6. Data Model
7. API / Interface Contracts
8. NFR Checklist
9. Observability, Security & Compliance
10. Fact-to-File Context
11. Attachments
12. Impact Analysis
13. Architecture Decisions
14. Open Questions
15. Assumptions & Risks

**plan.md sections:**
1. Scope Recap
2. Implementation Checklist
3. Rollout & Rollback
4. Test Hooks
5. Rollout Checkpoints & Risks
6. Rework Plan (N/A if not rework)

Also generate `index.md` (artifact index).

### Step F.1 — 中文总结文件（TODO 清单，必做步骤）

在 `$OUT`（即 `copilot-out/${JIRA_NO}/` 根目录，与 `docs/facts/raw/logs` 同级，不放入 `$DOCS/`）生成 `SUMMARY_CN.md`，用中文总结本次 design 的产出，方便非英文使用者快速了解要做什么。**每次 design 都必须生成/覆盖此文件，无论是否 rework。**

内容至少包含：
1. 需求概述（用中文复述 ticket 的核心诉求，基于 `ticketFact.json` / `ticketSummary.md`）
2. 本次设计产出文件清单（design.md / plan.md / index.md 等，附一句话说明各自作用）
3. **TODO 清单** —— 明确列出后续开发者/相关方需要做的事情（对照 `plan.md` 的 Implementation Checklist 提炼为中文条目，包含未决问题 Open Questions 需要谁来确认）
4. 风险/假设的中文提要（对照 design.md 的 Assumptions & Risks）
5. rework 情况说明（若 `decision == "rework"`，说明哪些内容发生变化）

### Step G — Run Artifacts

Generate manifest:
```bash
python .github/scripts/lib/artifacts.py --ticket-key ${JIRA_NO} --agent ai-design-doing \
  --run-id "${RUN_ID}" --files "$DOCS/design.md,$DOCS/plan.md,$DOCS/index.md,$OUT/SUMMARY_CN.md"
```

### Step H — Output Hard Gate

Run `/output-check` for `ai-design-doing` + `JIRA_NO`.
If ANY missing → do NOT update Jira; comment failure and exit.

### Step I — Publish to Jira

Run `/jira-publish` skill:
```bash
python .github/skills/jira-publish/scripts/jira_publish.py --jira-no ${JIRA_NO} \
  --run-id "ai-design-doing__${RUN_ID}" \
  --files "$DOCS/index.md,$FACTS/manifest.json,$DOCS/design.md,$DOCS/plan.md,$OUT/SUMMARY_CN.md" \
  --comment "<summary>" --retention ${ATTACHMENT_RETENTION}
```

Add label `AI_Dev`.

### Step J — 更新项目记忆（LEARNINGS.md，必做）

在设计过程中，若发现了静态代码分析和现有知识库文档都**没有**覆盖的项目知识（例如：隐藏的业务规则、容易踩坑的字段/接口、命名或历史遗留的坑、用户对需求/设计的纠正意见等），追加写入涉及仓库的 `docs/codebase/{ProjectName}/LEARNINGS.md`：

```markdown
- [{ISO8601日期}] [{JIRA_NO}] [status: raw] {一句话描述这个知识点，尽量给出具体文件/接口/表名}
```

规则：
1. 只追加，不改写、不删除已有条目。
2. 没有新发现时可以不追加（不要为了写而写）。
3. 用户在对话中对设计的纠正/反馈，必须记录（同时按现有规则也写入 `logs/lesson-learn.json`，二者用途不同：lesson-learn 记录"agent 执行/流程问题"，LEARNINGS.md 记录"项目本身的知识"）。

## Response Format

- Status: `SKIPPED` / `COMPLETED` / `BLOCKED`
- `JIRA_NO`, `EXPECTED_STATUS`, `TRANSITION_TO`
- Rework decision: `decision`, `reason`, `requirementChanged`
- Attachment count
- Produced files list (must include `$OUT/SUMMARY_CN.md`)
- If completed: Jira comment posted, files uploaded, transition result
