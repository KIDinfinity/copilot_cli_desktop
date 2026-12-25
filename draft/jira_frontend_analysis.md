# Jira Ticket 前端开发文档需求分析

> 分析日期: 2026-10-12
> Sprint: VenusSprint193

---

## 一、需要前端开发输出文档的 Ticket（8 个）

这些 Ticket 明确涉及前端页面、UI 界面、用户交互或展示需求，需要前端开发输出设计/技术文档。

### 1. HKOS-3709 — Allow update PA data when PA Case is Completed
| 字段 | 内容 |
|------|------|
| **Type** | Urgent Request |
| **Status** | Requirement Review |
| **Assignee** | Kiko Zhang |
| **Summary** | (GOOWB-1565) Allow update PA data when PA Case is Completed |
| **前端需求** | ✅ Claim User 需要**查看 Provider Portal 更新后的最新 PA 数据** |
| **前端文档类型** | 数据展示页面设计、PA 数据更新状态交互 |

---

### 2. MYNB-7141 — New API to receive initial payment detail and trigger receipt creation
| 字段 | 内容 |
|------|------|
| **Type** | Story |
| **Status** | New issue |
| **Assignee** | Jane Zheng |
| **Summary** | [MHIT] New API to receive initial payment detail and trigger receipt creation |
| **前端需求** | ⚠️ 可能涉及 payment 详情展示和 receipt 查看界面（需与 Owner 确认） |
| **前端文档类型** | Payment 详情页、Receipt 展示/下载组件 |

---

### 3. MYNB-7142 — Counter offer letter & Email & Esubmission
| 字段 | 内容 |
|------|------|
| **Type** | Story |
| **Status** | New issue |
| **Assignee** | Jane Zheng |
| **Summary** | [MHIT] Counter offer letter & Email & Esubmission |
| **前端需求** | ✅ Email 模板展示、E-submission 表单提交、Letter 预览 |
| **前端文档类型** | 邮件模板组件、电子提交表单、Letter 预览/打印 |

---

### 4. FCMTH-219 — Void Letter Preparation
| 字段 | 内容 |
|------|------|
| **Type** | Urgent Request |
| **Status** | REQUIREMENT DOING |
| **Assignee** | Jane Zheng |
| **Summary** | (FICMS-76) 6.1. Void Letter Preparation |
| **Description** | As a Claims Admin, I want the system to generate Void Letters automatically through the CCM service so that standardized void notifications are produced and stored for fraud detection cases. |
| **前端需求** | ✅ Void Letter 展示/预览/打印界面 |
| **前端文档类型** | Letter 预览组件、打印布局、CCM 服务集成展示 |

---

### 5. FCMTH-302 — Alert Claims Assessor for pending case review
| 字段 | 内容 |
|------|------|
| **Type** | Urgent Request |
| **Status** | New issue |
| **Assignee** | Jane Zheng |
| **Summary** | (FICMS-82) 5.3. Alert Claims Assessor for pending case review |
| **前端需求** | ⚠️ Alert 弹窗/通知栏组件（描述为空，需与 Owner 确认 Alert 形式） |
| **前端文档类型** | Alert 组件设计、通知栏交互、Pending Case 列表展示 |

---

### 6. FCMTH-307 — ICD10 Assessment Report
| 字段 | 内容 |
|------|------|
| **Type** | Urgent Request |
| **Status** | New issue |
| **Assignee** | Jane Zheng |
| **Summary** | （FICMS-86）7.3.2. ICD10 Assessment Report |
| **前端需求** | ⚠️ 评估报告展示（描述为空，需确认是前端展示还是仅导出文件） |
| **前端文档类型** | 报告列表页、报告详情页、数据可视化（如需要） |

---

### 7. FCMTH-308 — Email Submission Tracking
| 字段 | 内容 |
|------|------|
| **Type** | Urgent Request |
| **Status** | New issue |
| **Assignee** | Jane Zheng |
| **Summary** | （FICMS-26）7.3.1. Email Submission Tracking |
| **前端需求** | ⚠️ Email 提交跟踪（描述为空，需确认是前端列表还是后台任务） |
| **前端文档类型** | 跟踪列表页、状态展示、时间线组件 |

---

### 8. FCMTH-319 — Create Void Letter Process
| 字段 | 内容 |
|------|------|
| **Type** | Story |
| **Status** | New issue |
| **Assignee** | Jane Zheng |
| **Summary** | Create Void Letter Process |
| **前端需求** | ⚠️ 与 FCMTH-219 配套的 Letter 创建流程（描述为空，需确认流程界面） |
| **前端文档类型** | 流程向导组件、表单填写、Letter 预览 |

---

## 二、不需要前端文档的 Ticket（7 个）

这些 Ticket 属于纯后端 API、系统逻辑、定时任务、权限控制等，不涉及前端页面。

### 1. MDLTH-12050 — Change Based Endpoint for get document (ECM) and get voicefile (S3)
| 字段 | 内容 |
|------|------|
| **Type** | Urgent Request |
| **Status** | Requirement Review |
| **Assignee** | Amber Huang |
| **前端需求** | ❌ 纯后端 API Endpoint 变更 |

---

### 2. MDLTH-12049 — Change Endpoints and API Header for PANager
| 字段 | 内容 |
|------|------|
| **Type** | Urgent Request |
| **Status** | Requirement Review |
| **Assignee** | Amber Huang |
| **前端需求** | ❌ 纯后端 API Header 和 Endpoint 调整 |

---

### 3. MDLTH-11879 — CO memo 非医疗用户审批问题
| 字段 | 内容 |
|------|------|
| **Type** | Urgent Request |
| **Status** | REQUIREMENT DOING |
| **Assignee** | Kiko Zhang |
| **Summary** | (INC0618981/INC0641776) OPUS-7720 THA/OPUS (NB) - CO memo 非医疗用户可审批 |
| **Description** | As an Underwriting user, I want CO memo to be unavailable for manual selection while still allowing system-generated CO memo to be displayed... |
| **前端需求** | ❌ 后端权限控制和 memo 状态管理 |

---

### 4. FCMTH-185 — Build BPM Relation Link
| 字段 | 内容 |
|------|------|
| **Type** | Urgent Request |
| **Status** | REQUIREMENT DOING |
| **Assignee** | Jane Zheng |
| **Summary** | Build BPM Relation Link |
| **Description** | As a System Administrator, I want to establish integrated BPM relation links across the upload, fraud detection, APS, nurse review, and refund processes... |
| **前端需求** | ❌ 纯后端 BPM 流程关联 |

---

### 5. MDLHK-1501 — Auto wakeup exception handling
| 字段 | 内容 |
|------|------|
| **Type** | Story |
| **Status** | REQUIREMENT DOING |
| **Assignee** | Jane Zheng |
| **Summary** | [Internal] Auto wakeup - exceptional handling |
| **Description** | As a System Administrator, I want to implement exception handling for the auto wakeup process so that system errors are captured and logged... |
| **前端需求** | ❌ 后端异常处理/日志 |

---

### 6. MDLTH-12047 — Lead Management Duplicated Memo
| 字段 | 内容 |
|------|------|
| **Type** | Urgent Request |
| **Status** | Requirement Review |
| **Assignee** | Amber Huang |
| **Summary** | (OPUS-7710) TH_BAU Lead Management Duplicated Memo |
| **Description** | Opus to de-duplicate the memoCode when passing the information to Lead management... |
| **前端需求** | ❌ 后端数据去重和传输逻辑 |

---

### 7. HKCT-236 — Claim Auto Close 使用 Common Due Date Logic
| 字段 | 内容 |
|------|------|
| **Type** | Urgent Request |
| **Status** | Requirement Review |
| **Assignee** | Kiko Zhang |
| **Summary** | (GOOWB-1515) Claim Auto Close 使用 Common Due Date Logic |
| **Description** | As a Claims Assessor, I want the system to determine Auto Close eligibility and maintain Due Date when a Pending Memo is created... |
| **前端需求** | ❌ 后端定时任务/Due Date 计算逻辑 |

---

## 三、不确定项（待确认，1 个）

### FCMTH-320 — Auto Activity - Prepare Void Policy Data
| 字段 | 内容 |
|------|------|
| **Type** | Story |
| **Status** | New issue |
| **Assignee** | Jane Zheng |
| **Summary** | Auto Activity - Prepare Void Policy Data |
| **前端需求** | ❓ 描述为空，需确认是否有前端配置/查看界面 |
| **建议** | 与 Jane Zheng 确认是否为纯后台任务 |

---

## 四、结论

| 分类 | 数量 | Ticket 列表 |
|------|------|-------------|
| **需要前端文档** | 8 | HKOS-3709, MYNB-7141, MYNB-7142, FCMTH-219, FCMTH-302, FCMTH-307, FCMTH-308, FCMTH-319 |
| **不需要前端文档** | 7 | MDLTH-12050, MDLTH-12049, MDLTH-11879, FCMTH-185, MDLHK-1501, MDLTH-12047, HKCT-236 |
| **待确认** | 1 | FCMTH-320 |

### 重点提示
- **FCMTH-308、FCMTH-307、FCMTH-302、FCMTH-319、FCMTH-320** 的描述为空，建议与 Owner **Jane Zheng** 确认是否有前端需求
- **MYNB-7141** 涉及 payment 详情和 receipt，大概率有前端查看页面，建议确认
