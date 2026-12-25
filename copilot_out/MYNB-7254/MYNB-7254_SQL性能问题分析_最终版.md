# MYNB-7254 TAKAFUL New Business Report 性能问题综合分析报告

## 1. 概述

**问题单号**: MYNB-7254  
**分析日期**: 2026-10-21  
**Region**: MY（FWD Takaful）  
**分析对象**: 数据集 `DATA_BS_NB_00001`（MY 专用变体 `DATA_MY_NB_00007`）  
**关联变更文件**: `20260930-03-updateData-rpc_data_set-VNNB-4845.xml`、`20260625-03-updateData-rpc_data_set-MDLTH-10505.xml`

### 1.1 用户反馈

> The report generation time for **FWDIB** is noticeably faster than **FWD Takaful**, even though the FWDIB report size is 3-4 times larger.

即：**FWD Takaful（MY）的 NB Report 比 FWDIB 慢很多，但数据量反而更小**。用户明确指向 2024 年 FWDIB 做过的同类性能优化（CAP-6162）。

### 1.2 EXPLAIN 关键数据总览

| 考察维度 | 关键数值/现象 | 严重程度 |
|---|---|---|
| **最大单表扫描** | `bpm_biz_process` (bp) 全表扫描 **761,661 行** × 2 次 | 🔴 高 |
| **最大派生表扫描** | `<derived7>` (~bbp) 被重复物化 **5 次**，每次扫描 **~1,597,801 行** | 🔴 高 |
| **最大关联表扫描** | `uw_client_role` (ucr) 全表扫描 **2,198,466 行** × 2，Using temporary; Using filesort | 🔴 高 |
| **子查询物化扫描** | `evy_ru_reason_detail` (errd) 全表扫描 **221,584 行**，MATERIALIZED | 🟡 中 |
| **最外层 DISTINCT** | 预估行数 `18446744073709551615`（2⁶⁴‑1），Using temporary | 🔴 高 |
| **Using filesort** | bp / ucr / derived7 / derived21 均出现大规模 filesort | 🟡 中~高 |
| **Using temporary** | 多处派生表/CTE产生临时表 | 🟡 中~高 |

> **最严重发现**：`flowable.bpm_biz_process` 有 **5 个可用索引**（`ind_proc_ins_id`、`idx_case_category`、`idx_case_category_status`、`idx_inquiry_business_no`、`idx_case_category_submission_date`、`idx_case_category_proc_business`），`possible_keys` 全部有值，但最终 **`key = NULL`** + **`type = ALL`**，走了全表扫描 76 万行 —— **这是典型且可修复的性能缺陷**。

---

## 2. 根因论证

### 2.1 根因一（主因）：`straight_join` 强制固定驱动表，扼杀索引选择

数据集 SQL（`DATA_BS_NB_00001`）的 `base` CTE 写法：

```sql
from flowable.bpm_biz_process bp
straight_join flowable.act_hi_procinst ahp on ahp.PROC_INST_ID_ = bp.proc_inst_id
straight_join flowable.act_hi_taskinst aht  on aht.PROC_INST_ID_ = bp.proc_inst_id
where bp.case_category in ('BP_NB_CTG003','BP_AP_CTG02','BP_NB_CTG002','BP_NB_CTG001')
/*bs_submission_date*/ /*bs_decision_date*/ /*bs_business_no*/ /*bs_policy_effective_date*/ /*ph_issue_date*/
```

- `STRAIGHT_JOIN` **强制 MySQL 按书写顺序固定驱动表**，禁止优化器重排连接顺序。
- 于是 `bp` 必须作为**驱动表被完整读取**，无法转为被驱动表去走 `idx_case_category_submission_date`。
- 这正好解释 EXPLAIN：`possible_keys` 列出了索引，但 `key = NULL` + `type = ALL`。
- 后果：76 万行案件全表扫描 → 再逐行驱动 `act_hi_taskinst`，中段长时间无输出，页面/导出表现为「很慢」。

> 代码证据（MyBatis/数据集脚本）：`owb-report-center/db/src/main/resources/db/changelog/20260930-03-updateData-rpc_data_set-VNNB-4845.xml`、`20260625-03-updateData-rpc_data_set-MDLTH-10505.xml` 均含 `straight_join`。

### 2.2 根因二：`base` CTE 先做重 JOIN 再分区排名，放大扫描量

`base` CTE 先把 `bpm_biz_process` × `act_hi_procinst` × `act_hi_taskinst` **三表 JOIN 展开**，再做：
- `base_ranked`：两个 `row_number() over (partition by inquiry_business_no ...)` 窗口函数
- `latest`：取 `rn_desc = 1`
- `base_agg`：`group by inquiry_business_no`

即「**先展开、后收敛**」。案件表未过滤（仅 `case_category` 4 值 + 日期占位符），`act_hi_taskinst` 又是每 proc 多行，展开后行数被放大数倍，才进入窗口函数排序。

### 2.3 根因三：小结果集后才 JOIN 的大 CTE 未预过滤（与 MDLTH-10605 同源）

- `uci2` / `uci3` / `ucvs` / `uif2` 都是 `owb_nb.uw_client_info × uw_client_role`，**INNER JOIN `bbp` 后**才聚合。
- EXPLAIN 中 `ucr` 走 `type=ALL` 扫 **219 万行 + Using filesort**，正是因为在被 `bbp` 收窄之前就开始全表扫。
- `errd`（`evy_ru_reason_detail`，22 万行）作为 MATERIALIZED 子查询全表扫描，也是同一模式。
- `usi` CTE 对 `security_user_group` 的 `group by user_id` + `where user_id in (select assignee from bbp)`，派生表 `<derived7>`（**159 万行**）被 **重复物化 5 次**（id=2/9/23/48/108），每次都要重算。

### 2.4 根因四（治理根因）：MY 使用了「旧版」数据集脚本

关键对比 —— 仓库中存在两套 NB Report 脚本：

| 版本 | 文件 | 特征 | 性能 |
|---|---|---|---|
| **优化版（推荐）** | `20250815-04-updateData-MYNB-5566-teemo.xml`（`context="my"`）`DATA_MY_NB_00007` | `ranked_bp` 先 `ROW_NUMBER() OVER (PARTITION BY bp.inquiry_business_no ORDER BY aht.START_TIME_ DESC)` 收敛到 `rn=1`，**再**关联其他表；无 `straight_join`；含 `bp.not_wait = 1` 预过滤 | ✅ 先收窄再 JOIN |
| **慢版（当前 EXPLAIN 对应）** | `20260930-03-...-VNNB-4845.xml`、`20260625-03-...-MDLTH-10505.xml`（**无 region context，全局生效**） | `base` → `base_ranked` → `latest` → `base_agg`，三表 `straight_join` 全展开 | ❌ 全表扫描 76 万 |

- `20260123-01-updateDate-rpc_data_set-kane.xml` 版本已用 `row_number()` 且无 `straight_join`，属中间态。
- **MYNB-5566（MY 专用优化版）在 2025-08 就做过一次设计**，但后续 VNNB-4845（2026-09）/ MDLTH-10505（2026-06）等**无 context 的全局脚本**很可能把 MY 库覆盖回了慢版 —— 这正好解释「FWDIB 快、MY 慢」。

> 也与知识库 `biz-mdlth10605-task-tat-report-export` 记录的教训一致：**无 `context=` 的 Liquibase changeset 会全局生效，反复覆盖各 region 的本地优化**。

---

## 3. 逐层 EXPLAIN 瓶颈分析

### 3.1 `base` CTE → `bpm_biz_process` 全表扫描 × 2

**SQL 片段**:
```sql
with base as (
  select ...
  from flowable.bpm_biz_process bp
  straight_join flowable.act_hi_procinst ahp on ahp.PROC_INST_ID_ = bp.proc_inst_id
  straight_join flowable.act_hi_taskinst aht on aht.PROC_INST_ID_ = bp.proc_inst_id
  where bp.case_category in (...
  /*bs_submission_date*/ /*bs_decision_date*/ /*bs_business_no*/ /*bs_policy_effective_date*/ /*ph_issue_date*/
)
```

**EXPLAIN 表现**:
- 出现 **2 次** `bp` 全表扫描，每次约 761,661 行
- 无可用索引（`possible_keys=NULL`, `key=NULL`）
- 伴随 `Using where; Using filesort`（或 `Using temporary`）

**根因**:
1. `bp.case_category` 无有效索引，导致必须全表扫描后再 `WHERE` 过滤。
2. 注释 `/*bs_xxx*/` 表明该 SQL 可能是**字符串拼接型动态 SQL** — 若外层未传入 `submission_date`、`business_no` 等过滤条件，WHERE 子句极度宽松，扫描面巨大。
3. CTE `base` 被 `base_ranked` 与 `main_process` **分别引用**（两次独立展开/物化），导致同一数据被重复生产一次。
4. **`STRAIGHT_JOIN` 强制 `bp` 作为驱动表**，彻底堵死了优化器通过索引（如 `idx_case_category_submission_date`）来减少扫描面的可能。

### 3.2 `base_ranked` CTE → 窗口函数排序 1.6M 行

**SQL 片段**:
```sql
base_ranked as (
  select b.*,
    row_number() over (partition by b.inquiry_business_no order by b.ahp_start desc, b.aht_start desc, b.id asc) as rn_desc,
    row_number() over (partition by b.inquiry_business_no order by b.ahp_start asc, b.aht_start desc, b.id asc) as rn_asc
  from base b
)
```

**EXPLAIN 表现**:
- `<derived7>` 规模达 **1,597,801 行**
- 执行窗口函数需将所有行按照 `inquiry_business_no` 排序，产生大规模内存/磁盘排序

**根因**:
`base` 未做足够前置过滤，1.6M 行全部参与 `ROW_NUMBER()` 分区排序；此外 `latest` 只需要 `rn_desc = 1`（最新一条），`base_agg` 还需要 `rn_asc = 1`（最早一条），意味着同一数据需同时维护两条窗口排序规则，进一步推高排序成本。

### 3.3 `bbp` 派生表被重复扫描

**SQL 片段**:
```sql
bbp as (select ... from latest l left join base_agg ba using (inquiry_business_no))
```

**EXPLAIN 表现**:
- `<derived7>`（约等价于 bbp/latest）在最终 SELECT 及后续 CTE 中以 `ref` 或 `ALL` 方式被引用 **十余次**
- 每次引用对派生表进行扫描或索引查找，合计访问量极大
- **被重复物化 5 次**（id=2/9/23/48/108）

**根因**:
MySQL 在实现多 CTE 关联时，若无法将派生表最优地物化/索引化，后续每个 `LEFT JOIN` / `INNER JOIN` 都可能触发对该派生表的重复读取，产生类似 N+1 的放大效应。

### 3.4 `uw_client_role` (ucr) 全表扫描 × 2

**SQL 片段**:
```sql
-- uci3 CTE
inner join owb_nb.uw_client_role ucr
  on uci.application_no = ucr.application_no and uci.customer_seq_no = ucr.customer_seq_no
  and ucr.customer_role = 'CUS005'

-- uif2 CTE
inner join owb_nb.uw_client_role ucr
  on uif.application_no = ucr.application_no and uif.client_id = ucr.client_id
  and ucr.customer_role = 'CUS002'
```

**EXPLAIN 表现**:
- ucr 出现 **2 次** `type=ALL`，每次 **2,198,466 行**
- 均伴随 `Using where; Using temporary; Using filesort`

**根因**:
- `ucr` 缺少基于 `customer_role` 的复合索引，优化器无法利用索引快速定位 `'CUS005'` / `'CUS002'` 角色。
- 虽然 `ucr` 已有 `idx_client_id`、`idx_application_no_client_id` 等索引，但查询条件需要 `customer_role + application_no + client_id/seq_no` 的组合过滤，现有索引不匹配。
- 更深层的根因：在被 `bbp` 收窄之前，`ucr` 就已开始全表扫描和排序 —— 属于「大表先扫、小表后合」的反模式。

### 3.5 `evy_ru_reason_detail` (errd) 全表物化扫描

**SQL 片段**:
```sql
errg as (
  select ...
  where errg.start_time is not null
    and exists (
      select 1
      from venus_envoy.evy_ru_reason_detail errd
      inner join venus_envoy.evy_cfg_reason_group ecrg
        on errd.reason_code = ecrg.reason_code and ecrg.is_internal = 0
      where errd.reason_group_id = errg.id
    )
  group by errg.inquiry_business_no
)
```

**EXPLAIN 表现**:
- `errd` 以 `type=ALL` 全表扫描 **221,584 行** 进行 MATERIALIZED 子查询
- 外层 `errg` 仅命中少量行（rows≈1），但物化过程却读取整张 errd

**根因**:
`errd.reason_group_id` 虽然参与 `WHERE`，但 MySQL 对 `EXISTS (SELECT ... WHERE errd.reason_group_id = errg.id)` 采取**物化策略**时，`errd` 的索引无法被有效利用，导致整表进入物化临时表。

### 3.6 最外层 `DISTINCT` + Using temporary（行数爆炸）

**SQL 片段**:
```sql
select distinct
  bs_submission_date, bs_decision_date, ..., case when pre_define_decision = 'Y' then 'Y' else 'N' end as pre_define_decision, ...
from (...) t
```

**EXPLAIN 表现**:
- `id=1 PRIMARY <derived2>` -> `type=ALL`, `rows=18446744073709551615`（MySQL 最大无符号整型，意味着估算值已达极端）
- `Extra=Using temporary`

**根因**:
1. `bbp`（去重后的最新记录）约 160 万业务号级别。
2. 外层通过 `LEFT JOIN` 挂接了 **~15 张表/CTE**，虽然大多数是一对一或一对极少，但个别关联（如 `upc`、`errg`、`information`、`sla`）若存在数据重复，会导致行膨胀。
3. 开发者使用 `DISTINCT` 兜底去重，但在百万级基数上构造临时表并去重，代价极高 —— 本质上是用数据库做**大结果集去重**来掩盖关联条件不精确的问题。
4. 另外需要注意：SELECT 列表中同时出现了 `case when pre_define_decision = 'Y' then 'Y' else 'N' end as pre_define_decision`，与字段 `bs_pre_define_decision`（来自 bbp）语义重复，说明 SELECT 存在冗余字段设计或历史遗留。

---

## 4. 根本原因归类

| 类别 | 具体问题 | 涉及对象 | 关联根因 |
|---|---|---|---|
| **`STRAIGHT_JOIN` 反模式** | 强制 `bp` 为驱动表，扼杀优化器索引选择 | `bpm_biz_process` | 根因一 |
| **索引未被利用** | `possible_keys` 有 5 个索引但 `key=NULL` | `bpm_biz_process` | 根因一 |
| **CTE 重复展开** | `base` 在 `base_ranked` 与 `main_process` 各展开一次 | `base` | 根因二 |
| **「先展开、后收敛」模式** | 三表 JOIN 全展开后做窗口函数排序 | `base_ranked` | 根因二 |
| **派生表反复物化** | `<derived7>` 被大量 CTE 引用 5 次 | `bbp` | 根因三 |
| **大表先扫、小表后合** | `ucr` 219万行在被 `bbp` 收窄前全扫 | `uw_client_role` | 根因三 |
| **子查询 MATERIALIZED** | `errd` 22万行整表物化 | `evy_ru_reason_detail` | 根因三 |
| **动态 SQL 过滤缺失** | 若外部未注入条件，查询范围失控 | 整体 | - |
| **全局脚本覆盖区域优化** | 无 `context` 的 changeset 把 MY 优化版覆盖回慢版 | 版本治理 | 根因四 |

---

## 5. 优化建议（按预期收益排序）

### 5.1 P0 级：收益最高的改动

#### 1. 去掉 `base` CTE 中的 `straight_join`，改为 `INNER JOIN`

- `STRAIGHT_JOIN` 强制 MySQL 按书写顺序固定驱动表，禁止优化器重排连接顺序。
- 去掉后，优化器可自主选择驱动表 —— 当 `case_category` + `submission_date` 等条件存在时，优化器极可能选择走 `idx_case_category_submission_date`，将 76 万行全扫降为仅命中符合条件的少量行。
- 这是**投入最小、收益最高**的单点修改。

#### 2. 改为「先收敛再 JOIN」模式

参照 `DATA_MY_NB_00007`（MYNB-5566，2025-08 已完成的 MY 专用优化版）：

```sql
WITH ranked_bp AS (
  SELECT bp.*, aht.ASSIGNEE_,
         ROW_NUMBER() OVER (PARTITION BY bp.inquiry_business_no
                            ORDER BY COALESCE(aht.START_TIME_, ahp.START_TIME_) DESC, bp.id ASC) AS rn_desc
  FROM flowable.bpm_biz_process bp
  INNER JOIN flowable.act_hi_procinst ahp ON ahp.PROC_INST_ID_ = bp.proc_inst_id
  INNER JOIN flowable.act_hi_taskinst  aht ON aht.PROC_INST_ID_ = bp.proc_inst_id
  WHERE bp.case_category IN ('BP_NB_CTG003','BP_AP_CTG02','BP_NB_CTG002','BP_NB_CTG001')
    /*bs_submission_date*/ /*bs_business_no*/
),
bbp AS (SELECT * FROM ranked_bp WHERE rn_desc = 1)   -- 关键：先收敛成小结果集
-- 其余 CTE 一律 INNER JOIN bbp 收窄后再聚合
```

- 核心思想：**先通过 `ROW_NUMBER() = 1` 把每个 `inquiry_business_no` 收敛到唯一最新记录**，再与 `nb_policy` / `uw_*` / `evy_*` 等维度表 JOIN。
- 收益：避免 `<derived7>`（159 万行）被重复物化 5 次，大幅削减 JOIN 基数和排序成本。

### 5.2 P1 级：重要的配套优化

#### 3. 给 `bpm_biz_process` 补齐/确认复合索引

- `idx_case_category_submission_date`（VENUS-julien/20251105-01）已存在，需确认 **MY 库实际已建**。
- 若 `case_category` 选择度低（四分类占比很高），可评估增加 **`(case_category, status, submission_date)`** 复合索引，覆盖最常见过滤组合。
- `bpm_biz_process` 最终仍需保留：`idx_case_category`、`idx_case_category_status`、`idx_inquiry_business_no`、`idx_case_category_proc_business` 等。

#### 4. 前置大表过滤

`uw_client_role`（219 万行）等 CTE 先按 `application_no IN (SELECT application_no FROM bbp)` 收窄，再聚合，消除 `type=ALL` + `Using filesort`。

具体做法：在 `uci2` / `uci3` / `ucvs` / `uif2` 等 CTE 中，将 `INNER JOIN bbp` 放在聚合之前，让 `ucr` 先只处理 `bbp` 中存在的 `application_no`。

#### 5. `evy_ru_reason_detail`（22 万行）的 `EXISTS` 子查询改窄

在某些 MySQL 版本中，`EXISTS` 的 MATERIALIZED 策略会导致整表物化。改写成更可控的方式：

```sql
left join (
  select errd.reason_group_id, 1 as has_external
  from venus_envoy.evy_ru_reason_detail errd
  inner join venus_envoy.evy_cfg_reason_group ecrg
    on errd.reason_code = ecrg.reason_code and ecrg.is_internal = 0
  group by errd.reason_group_id
) ext on ext.reason_group_id = errg.id
where errg.start_time is not null
```

然后在 `errg` select 中使用 `has_external is not null` 替代 `EXISTS`。

#### 6. 消除最外层 `DISTINCT`

`DISTINCT` 掩盖了关联后行膨胀的问题。建议：
- **逐层审计 LEFT JOIN 的 1:1 关系**，如 `upc` 的 `is_main='Y'` 是否保证唯一。
- 若每个关联确实是一对一，可直接去掉 `DISTINCT`。
- 若个别关联存在 1:N 导致膨胀，可在该子查询内部先做 `GROUP BY` / `DISTINCT` 做**前置聚合**，避免把膨胀带到最外层。
- 在百万级数据下，将 `DISTINCT` 下沉到各维度 CTE 内，通常比在最终 30+ 列上做 `DISTINCT` 快一个数量级以上。

### 5.3 P2 级：治理与架构层面

#### 7. 统一 Region 数据集版本，防止全局脚本覆盖

- 为 MY 显式声明 **`context="my"`** 的 Liquibase changeset，避免被 VNNB-4845 / MDLTH-10505 等**无 context 全局脚本**覆盖。
- 对齐知识库 `biz-mdlth10605-task-tat-report-export` 的教训：**无 `context=` 的 changeset 会全局生效，反复覆盖各 region 的本地优化**。
- 建议建立 region 数据集变更审查机制：任何涉及 `DATA_BS_NB_00001` / `DATA_MY_NB_00007` 的全局脚本，必须评估对 MY 的影响。

#### 8. 结果缓存/预聚合表

本查询本质上是把分散在多系统的案件、保单、客户、代理人、核保决策、SLA 等信息做**宽表 JOIN**。若查询频率高、实时性要求不是秒级，可建立**物化视图/夜间宽表**（如 `vw_biz_case_wide`），将各维度提前聚合写入一张汇总表，查询直接从汇总表取数。

#### 9. 只读副本/查询分离

该查询涉及大量排序、临时表、文件排序等操作，若直接打到主库/主节点，对线上业务影响极大。强烈建议将此类**报表/分析型查询路由到只读从库**。

#### 10. 强制分页/严格过滤前置（应用层）

- 若本 SQL 是用于**列表查询接口**，绝不应在没有任何过滤条件时扫描全量历史案件。
- 建议在代码层**强制注入**时间窗口（如 `bp.submission_date >= ?`）或分页锚点，并在索引中支持这些过滤字段。
- 即使前端可传空，也应在后端**拒绝空条件过查**，或限定默认时间窗口（如最近 30 / 90 天）。

#### 11. 数据归档

若 `bpm_biz_process` 与 `uw_client_role` 等表历史数据长期累积（百万+），应按业务周期对冷数据进行归档或分区，缩小活跃数据集。

---

## 6. 风险与影响评估

| 风险项 | 影响描述 |
|---|---|
| **慢查询堆积** | 该 SQL 在无前置过滤时全量扫描，执行时间可能达**数十秒至数分钟**，导致数据库连接池耗尽、请求超时、前端无响应。 |
| **主库/共享库 IO 打满** | 多张大表全表扫描 + filesort + temporary table 同时发生，会飙升 CPU 与磁盘 IO，拖慢同一实例上的其他业务。 |
| **MySQL tmpdir 磁盘溢出** | `Using temporary` 且中间结果集巨大时，MySQL 会写磁盘临时表；若并发执行多个该查询，tmpdir 可能被占满。 |
| **锁竞争（MyISAM/MariaDB 场景）** | 如底层表使用 MyISAM，大扫描在查询期间可能触发表锁阻塞写入。 |
| **OOM** | 大量派生表物化、GROUP_CONCAT、ROW_NUMBER 排序等消耗内存，实例内存配置不足时可能触发 OOM。 |
| **全局脚本反复覆盖区域优化** | 若无 `context` 治理，MY 的优化版（MYNB-5566）可能再次被后续全局脚本回退到慢版，形成性能退化循环。 |

---

## 7. 相关 Jira 与变更记录

| 类别 | Jira No | 说明 |
|---|---|---|
| **本次问题** | **MYNB-7254** | TAKAFUL New Business Report Performance |
| 用户引用的参照设计 | **CAP-6162** | 2024 年 FWDIB NB report 性能调优设计 |
| MY 专用优化版（可直接复用） | **MYNB-5566** | `DATA_MY_NB_00007`，已采用「先 rank 收敛再 JOIN」模式 |
| 引入当前慢版 SQL 的变更 | **VNNB-4845** | 2026-09 更新 `DATA_BS_NB_00001` |
| 引入当前慢版 SQL 的变更 | **MDLTH-10505** | 2026-06 同源更新 `DATA_BS_NB_00001` |
| 同族报表历史性能事故 | **MDLTH-10605**、**MDLTH-9990**、**MDLTH-5411** | 同源模式，全表扫描 → 导出超时 |
| 索引相关变更 | **OWBBAUT-3055**、**VENUS-18334** | `bpm_biz_process` 索引 |
| Git 关联 | **VENUS-13673** | mergeback V3.3.191_MY_20261204 |

---

## 8. 总结与行动项

本 SQL 性能问题的核心是**「低过滤宽查询」**叠加 **`STRAIGHT_JOIN` 反模式**和**版本治理缺陷**：

1. **核心瓶颈**：`flowable.bpm_biz_process` 被 **`STRAIGHT_JOIN` 强制为驱动表而全表扫描 76 万行**（`possible_keys` 有 5 个索引，`key=NULL`），叠加 `uw_client_role` 219 万行全扫、`errd` 22 万行物化全扫，以及 159 万行派生表被重复物化 5 次。

2. **SQL 模式根因**：`DATA_BS_NB_00001` 当前脚本采用「三表 `straight_join` 全展开 → 再窗口函数排名」的**反模式**；而已有的 MY 优化版（`DATA_MY_NB_00007`，MYNB-5566）采用「先 `ROW_NUMBER() = 1` 收敛再 JOIN」的正确模式。

3. **版本治理根因**：**MYNB-5566（MY 专用优化版）在 2025-08 就已完成**，但后续 VNNB-4845 / MDLTH-10505 等**无 `context` 的全局 changeset** 将 MY 库覆盖回了慢版 —— 这正好解释「FWDIB 快、MY 慢」。

4. **建议**：优先「**去除 `straight_join` + 改为先收敛再 JOIN**」，并统一 Region 数据集版本治理，避免再次被全局脚本覆盖。

**推荐按以下优先级处理**：

| 优先级 | 行动项 | 负责方 |
|---|---|---|
| **P0** | **去掉 `base` CTE 中的 `straight_join`**，改为 `INNER JOIN`，让优化器自主选择驱动表 | 开发 |
| **P0** | **改为「先收敛再 JOIN」**：参照 `DATA_MY_NB_00007`（MYNB-5566）重写 `base` CTE | 开发 |
| **P1** | **给 `bpm_biz_process` 确认/补齐复合索引**，确保 `idx_case_category_submission_date` 已在 MY 库生效 | DBA |
| **P1** | **前置大表过滤**：`uw_client_role`、`evy_ru_reason_detail` 等 CTE 先按 `bbp` 收窄 | 开发 |
| **P1** | **消除最外层 `DISTINCT`**，将去重下沉到各维度 CTE | 开发 |
| **P1** | **配置只读从库/报表库**，杜绝此类大查询直接打到生产主库 | 架构/运维 |
| **P2** | **统一 Region 数据集版本**：为 MY 显式声明 `context="my"` 的 changeset，防止全局脚本覆盖 | 开发/架构 |
| **P2** | **评估物化视图/宽表方案**，从根本上消除复杂多表 JOIN | 架构 |
| **P2** | **定期历史数据归档/分区**，保持活跃数据规模可控 | DBA |
| **P2** | **应用层强制分页/过滤前置**，拒绝空条件过查 | 开发 |

---

> **补充说明**：本分析基于 MySQL (或兼容 MariaDB) EXPLAIN 结果。若实际数据库为 Oracle、PostgreSQL 或其他引擎，执行计划差异（如 CTE 物化策略、窗口函数实现）可能导致部分结论微调，但整体瓶颈（`straight_join` 反模式、缺少索引利用、DISTINCT 兜底、CTE 重复展开）具有通用性。
