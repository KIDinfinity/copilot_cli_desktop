```txt
无前端❌
### MDLTH-12050 — TH_NB_PCIDSS Change Based Endpoint
**Owner:** Amber Huang | **Status:** Requirement Review
- 变更获取文档（ECM）和语音文件（S3）的后端 Endpoint
- **核心工作：** 后端 API 接口地址替换与路由调整

无前端❌
### MDLTH-12049 — TH_NB_PCIDSS Change Endpoints and API Header for PANager
**Owner:** Amber Huang | **Status:** Requirement Review
- 变更 PANager 模块的 API Endpoints 和请求 Header
- **核心工作：** 后端接口重定向 + Header 兼容性适配

无前端❌
### MDLTH-11879 — CO memo 非医疗用户审批问题
**Owner:** Kiko Zhang | **Status:** REQUIREMENT DOING
- **事故:** 非医疗用户也能看到并审批 CO memo
- **核心工作：** 后端权限校验 + memo 可见性控制，仅系统生成的 CO memo 能展示，禁止手动选择

无前端❌
### MDLHK-1501 — Auto wakeup 异常处理
**Owner:** Jane Zheng | **Status:** REQUIREMENT DOING
- 自动唤醒流程异常时无日志/无容错
- **核心工作：** 添加异常捕获、日志记录、失败时告警但不中断整体流程

无前端❌
### MDLTH-12047 — Lead Management Duplicated Memo
**Owner:** Amber Huang | **Status:** Requirement Review
- 同一个 memoCode 多次出现时传给前端重复数据
- **核心工作：** 后端去重 + 仅保留 3H2, 3G9, 93 三个 memoCode

无前端❌
### FCMTH-185 — Build BPM Relation Link
**Owner:** Jane Zheng | **Status:** REQUIREMENT DOING
- 跨系统流程（上传、欺诈检测、APS、护士审核、退款）缺乏关联
- **核心工作：** 后端建立 BPM 关联链路，实现端到端流程可追踪

无前端❌
### HKCT-236 — Claim Auto Close 使用 Common Due Date Logic
**Owner:** Kiko Zhang | **Status:** Requirement Review
- 自动关闭 Claim 使用了独立的逻辑，没有使用通用的逾期框架
- **核心工作：** 将 Auto Close 逻辑接入 Common Due Date 框架，Pending Memo 创建时自动判断逾期

无前端❌ （数据update但是应该没前端）
### HKOS-3709 — Allow update PA data when PA Case is Completed
**Owner:** Kiko Zhang | **Status:** Requirement Review
- PA Case 完成后，Provider Portal 更新了数据，但 Claim 侧看不到最新数据
- **核心工作：** ✅ 前端展示页面 + 后端数据同步，允许 Claim User 查看更新后的 PA 数据

有前端✅ （需要确定是开发letter还是letter相关的新功能开发）
### FCMTH-219 — Void Letter Preparation
**Owner:** Jane Zheng | **Status:** REQUIREMENT DOING
- 欺诈检测案件需要自动生成 Void Letter
- **核心工作：** ✅ 前端 Letter 预览/打印组件 + 后端 CCM 服务生成，标准化通知信件

需要完善需求Create Void Letter Process
### FCMTH-319 — Create Void Letter Process
**Owner:** Jane Zheng | **Status:** New issue
- 与 219 配套，Void Letter 的创建流程
- **核心工作：** ✅ 前端流程/向导界面 + 后端自动化 Letter 创建

有前端✅ （有alert）
### FCMTH-302 — Alert Claims Assessor
**Owner:** Jane Zheng | **Status:** New issue
- 待审核案件需要提醒 Claim Assessor
- **核心工作：** ✅ 前端 Alert/通知栏组件 + 后端 pending case 扫描与触发

=planning2（欺诈）
### FCMTH-308 — Email Submission Tracking
**Owner:** Jane Zheng | **Status:** New issue
- 邮件提交后需要跟踪状态
- **核心工作：** ⚠️ 前端跟踪列表/时间线组件 + 后端邮件状态记录（需确认具体需求）

应该是有FE =planning2（欺诈）
### FCMTH-307 — ICD10 Assessment Report
**Owner:** Jane Zheng | **Status:** New issue
- ICD10 评估报告生成
- **核心工作：** ⚠️ 前端报告展示界面 + 后端报告数据生成（需确认是前端展示还是导出文件）


### PHNB-7126 — FutureSure Plus Unit-Based Selling（设计阶段）
**Owner:** Amber Huang | **Status:** New issue
- FutureSure Plus 新险种的单元化销售模式设计
- **核心工作：** 🎨 产品方案设计，非开发 ticket，处于前期设计阶段

有前端✅ （360的name读取配置）
### VENUS-18477 — 360 Full Name Display Configuration Enhancement
**Owner:** Kiko Zhang | **Status:** Requirement Review
- 不同区域对姓名显示（first name, last name, middle name）的格式要求不同
- **核心工作：** ✅ 前端 Customer 360 姓名展示组件 + 后端配置管理，支持字段顺序自定义

有前端✅ （有信版修改）
### MYNB-7141 — New API for initial payment detail and trigger receipt
**Owner:** Jane Zheng | **Status:** New issue
- 接收首期付款详情并触发 Receipt 创建
- **核心工作：** ⚠️ 后端 API 开发，可能涉及前端 Payment/Receipt 查看页面

有前端✅ （有信版修改）
### MYNB-7142 — Counter offer letter & Email & Esubmission
**Owner:** Jane Zheng | **Status:** New issue
- Counter offer 需要生成 Letter、发送 Email、支持电子提交
- **核心工作：** ✅ 前端 Letter/Email 模板 + E-submission 表单 + 后端流程编排


### FCMTH-320 — Auto Activity - Prepare Void Policy Data
**Owner:** Jane Zheng | **Status:** New issue
- 自动化活动准备 Void Policy 的数据
- **核心工作：** ❓ 描述为空，需确认是否为纯后台任务（大概率是后端自动任务）

---
```

---

0.MDLTH-12050、MDLTH-12049没有ui

1.MDLTH-11879
让user有些memo无法选择 （后端过滤掉listmemos接口？）

2.HKOS-3709
无前端

3.VENUS-18477
fullname配置 需要也看一下 owb那边的360

4.FCMTH-302
有个alert

5.MYNB-7141
无前端

6.FCMTH-321
需要确认这个页面在哪个故事做

7.FCMTH-185
无前端

8.MYNB-7142
可能有新template

9.MDLHK-1501
dashboard+auditlog 记录

10.MDLTH-12047
无前端

11.HKCT-236
可能有，pending相关

12.FCMTH-219
有一堆template

FCMTH-319
FCMTH-320
FCMTH-321

确定的
1.VENUS-18477 （fullname 配置） Frank
2.FCMTH-302 （alert提示） Sherlock
3.MYNB-7142 （有template）Sherlock
4.MDLHK-1501 （异常标识，auditlog）Frank
5.FCMTH-219 （一堆template）Frank
