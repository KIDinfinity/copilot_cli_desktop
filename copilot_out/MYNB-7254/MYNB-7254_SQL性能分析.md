# MYNB-7254 SQL 性能分析报告

## 1. 概述

**问题单号**: MYNB-7254  
**分析日期**: 2026-10-21  
**分析对象**: 案件信息综合查询 SQL（业务场景为非新单/保单案件列表查询）  

该 SQL 是一个复杂的 CTE 嵌套查询，涉及约 **20+ 张表 / 派生表** 的关联，最终返回案件、保单、客户、代理人、核保决策等多维度字段。通过 EXPLAIN 发现查询在生产数据量级下存在严重性能瓶颈，主要体现在**多次全表扫描、派生表重复物化、超大临时表排序、缺少关键索引**等方面。

---

## 2. EXPLAIN 关键数据总览

| 考察维度 | 关键数值/现象 | 严重程度 |
|---|---|---|
| **最大单表扫描** | `bpm_biz_process` (bp) 全表扫描 **761,661 行** × 2 次 | 🔴 高 |
| **最大派生表扫描** | `<derived7>` (~bbp) 派生表扫描 **~1,597,801 行** 多次 | 🔴 高 |
| **最大关联表扫描** | `uw_client_role` (ucr) 全表扫描 **2,198,466 行** × 2，Using temporary; Using filesort | 🔴 高 |
| **子查询物化扫描** | `evy_ru_reason_detail` (errd) 全表扫描 **221,584 行** | 🟡 中 |
| **最外层 DISTINCT** | 预估行数 `18446744073709551615`（2⁶⁴‑1），Using temporary | 🔴 高 |
| **Using filesort** | bp / ucr / derived7 / derived21 均出现大规模 filesort | 🟡 中~高 |
| **Using temporary** | 多处派生表/CTE产生临时表 | 🟡 中~高 |

> 以上数据显示：本查询在多个热点表/派生表上重复进行**全表扫描与文件排序**，叠加最外层 `DISTINCT`，导致 CPU、内存、I/O 消耗巨大，极易触发慢查询甚至数据库连接池耗尽。

---

## 3. 逐层瓶颈分析

### 3.1 `base` CTE → `bpm_biz_process` 全表扫描 × 2

**SQL 片段**:
```sql
with base as (
  select ...
  from flowable.bpm_biz_process bp
  straight_join flowable.act_hi_procinst ahp on ahp.PROC_INST_ID_ = bp.proc_inst_id
  straight_join flowable.act_hi_taskinst aht on aht.PROC_INST_ID_ = bp.proc_inst_id
  where bp.case_category in (...)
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
3. 开发者使用 `DISTINCT` 兜底去重，但在百万级基数上构造临时表并去重，代价极高 — 本质上是用数据库做**大结果集去重**来掩盖关联条件不精确的问题。
4. 另外需要注意：SELECT 列表中同时出现了 `case when pre_define_decision = 'Y' then 'Y' else 'N' end as pre_define_decision`，与字段 `bs_pre_define_decision`（来自 bbp）语义重复，说明 SELECT 存在冗余字段设计或历史遗留。

---

## 4. 根本原因归类

| 类别 | 具体问题 | 涉及对象 |
|---|---|---|
| **索引缺失** | 无 `case_category` 索引 | `bpm_biz_process` |
| **索引缺失** | 无 `customer_role` 复合索引 | `uw_client_role` |
| **索引缺失** | 无 `reason_group_id` 有效索引（或索引未被使用） | `evy_ru_reason_detail` |
| **CTE 重复展开** | `base` 在 `base_ranked` 与 `main_process` 各展开一次 | `base` |
| **派生表反复引用** | `<derived7>` 被大量 CTE/FINAL SELECT 引用 | `bbp` |
| **窗口函数排序重** | 1.6M 行 × 2 套 ROW_NUMBER 排序 | `base_ranked` |
| **大结果集 DISTINCT** | 最外层去重导致超大临时表 | 最外层 SELECT |
| **动态 SQL 过滤缺失** | 若外部未注入 `business_no`、`submission_date` 等条件，查询范围失控 | 整体 |

---

## 5. 优化建议

### 5.1 索引优化（建议由 DBA 评估后实施）

1. **`flowable.bpm_biz_process`**
   - 创建复合索引：`idx_bpm_case_category_proc_inst (case_category, proc_inst_id, submission_date, inquiry_business_no, business_no, policy_no, status, current_activity_key)`
   - 或至少创建 `idx_case_category (case_category)`。
   - 若 `case_category` 选择度低（四分类占比很高），则需依赖 `submission_date`、`inquiry_business_no` 等字段进一步提升过滤效率。

2. **`owb_nb.uw_client_role`**
   - 创建复合索引：`idx_ucr_role_app_client (customer_role, application_no, client_id, customer_seq_no)`
   - 该表 220 万行，角色过滤 `'CUS002'` / `'CUS005'` 通常命中比例不高，索引收益明确。

3. **`venus_envoy.evy_ru_reason_detail`**
   - 创建/检查索引：`idx_errd_reason_group (reason_group_id, reason_code)`
   - 帮助 `EXISTS` 子查询或 JOIN 时快速过滤。

4. **`flowable.bpm_biz_process` 补充索引**
   - 若动态过滤字段（`submission_date`、`business_no`）经常被注入，建议建 `(submission_date, case_category)` 或 `(inquiry_business_no, case_category)` 索引。

### 5.2 SQL 改写建议（由开发团队评估）

#### A. 合并 CTE，减少 `base` 双重展开
当前 `base` 被 `base_ranked`（用于 `latest`、`bbp`）和 `main_process` 各用一次。如果 `main_process` 也可以从 `latest` / `bbp` 中推导，可省去一次 76 万行的全表扫描。示范思路：
```sql
main_process as (
  select inquiry_business_no,
         substring_index(group_concat(proc_inst_id order by ahp_start desc, id asc), ',', 1) as proc_inst_id
  from latest   -- 改为从 latest 取值，而非重新扫描 base
  where case_category in ('BP_NB_CTG001','BP_AP_CTG02')
  group by inquiry_business_no
)
```
但需注意是否仍保留 `base` 中其他列的需求。实际合并时需要根据业务含义调整。

#### B. 窗口函数与聚合合并，减少排序轮次
`base_agg` 使用 `group_by inquiry_business_no` + `substring_index(group_concat(...))` 从 160 万行中取首/尾记录，可与 `base_ranked` 合并为**更少的窗口函数列**：
```sql
base_ranked as (
  select b.*,
    row_number() over (partition by inquiry_business_no order by ahp_start desc, aht_start desc, id asc) as rn_desc,
    row_number() over (partition by inquiry_business_no order by ahp_start asc, aht_start desc, id asc) as rn_asc,
    first_value(full_stp) over (partition by inquiry_business_no order by ahp_start asc) as first_full_stp,
    first_value(is_sta)   over (partition by inquiry_business_no order by ahp_start asc) as first_is_sta,
    first_value(pre_define_decision_ind) over (partition by inquiry_business_no order by ahp_start desc, aht_start desc, id asc) as last_pre_define_decision_ind,
    first_value(appeal_flag) over (partition by inquiry_business_no order by ahp_start asc, aht_start desc, id asc) as first_appeal_flag
  from base b
)
```
这样 `latest` + `base_agg` 的内容可直接从窗口函数列取值，**取消一次 160 万行 GROUP BY**，降低排序和聚合开销。

#### C. 用 `LEFT JOIN` + `LIMIT 1` 子查询替代 `EXISTS`
在某些 MySQL 版本中，`EXISTS` 的 MATERIALIZED 策略会导致整表物化。如果 `errg` 需判断是否存在外部原因，可改写成更可控的方式：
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

#### D. 消除外层 `DISTINCT`
`DISTINCT` 掩盖了关联后行膨胀的问题。建议：
- **逐层审计 LEFT JOIN 的 1:1 关系**，如 `upc` 的 `is_main='Y'` 是否保证唯一。
- 若每个关联确实是一对一，可直接去掉 `DISTINCT`。
- 若个别关联存在 1:N 导致膨胀，可在该子查询内部先做 `GROUP BY` / `DISTINCT` 做**前置聚合**，避免把膨胀带到最外层。

在百万级数据下，将 `DISTINCT` 下沉到各维度 CTE 内，通常比在最终 30+ 列上做 `DISTINCT` 快一个数量级以上。

#### E. 强制分页/严格过滤前置
这是**最关键的 SQL 设计层面优化**：
- 若本 SQL 是用于**列表查询接口**，绝不应在没有任何过滤条件时扫描全量历史案件。
- 建议在代码层**强制注入**时间窗口（如 `bp.submission_date >= ?`）或分页锚点，并在索引中支持这些过滤字段。
- 即使前端可传空，也应在后端**拒绝空条件过查**，或限定默认时间窗口（如最近 30 / 90 天）。

### 5.3 架构/数据层面建议

1. **结果缓存/预聚合表**
   - 本查询本质上是把分散在多系统的案件、保单、客户、代理人、核保决策、SLA 等信息做**宽表 JOIN**。
   - 若查询频率高、实时性要求不是秒级，可建立**物化视图/夜间宽表**（如 `vw_biz_case_wide`），将各维度提前聚合写入一张汇总表，查询直接从汇总表取数。

2. **只读副本/查询分离**
   - 该查询涉及大量排序、临时表、文件排序等操作，若直接打到主库/主节点，对线上业务影响极大。
   - 强烈建议将此类**报表/分析型查询路由到只读从库**。

3. **数据归档**
   - 若 `bpm_biz_process` 与 `uw_client_role` 等表历史数据长期累积（百万+），应按业务周期对冷数据进行归档或分区，缩小活跃数据集。

---

## 6. 风险与影响评估

| 风险项 | 影响描述 |
|---|---|
| **慢查询堆积** | 该 SQL 在无前置过滤时全量扫描，执行时间可能达**数十秒至数分钟**，导致数据库连接池耗尽、请求超时、前端无响应。 |
| **主库/共享库 IO 打满** | 多张大表全表扫描 + filesort + temporary table 同时发生，会飙升 CPU 与磁盘 IO，拖慢同一实例上的其他业务。 |
| **MySQL tmpdir 磁盘溢出** | `Using temporary` 且中间结果集巨大时，MySQL 会写磁盘临时表；若并发执行多个该查询，tmpdir 可能被占满。 |
| **锁竞争（MyISAM/MariaDB 场景）** | 如底层表使用 MyISAM，大扫描在查询期间可能触发表锁阻塞写入。 |
| **OOM** | 大量派生表物化、GROUP_CONCAT、ROW_NUMBER 排序等消耗内存，实例内存配置不足时可能触发 OOM。 |

---

## 7. 总结与行动项

本 SQL 性能问题的核心是**“低过滤宽查询”**：在前置过滤极弱的情况下，对百万级数据进行了多轮 CTE 展开、窗口函数排序、派生表关联与最终全局 DISTINCT。

**推荐按以下优先级处理**：

| 优先级 | 行动项 | 负责方 |
|---|---|---|
| **P0** | **在应用层严格限制查询条件**（必须传入时间窗口、业务号等强过滤），拒绝空条件过查。 | 开发 |
| **P0** | **创建 `uw_client_role(customer_role, application_no, ...)` 复合索引**，消除 220 万行全表扫描。 | DBA |
| **P1** | **创建 `bpm_biz_process(case_category, proc_inst_id, submission_date)` 复合索引**，减少 base 扫描面。 | DBA |
| **P1** | **改写 SQL**：合并 `latest` + `base_agg`，去掉外层 `DISTINCT`，将去重下沉到各子 CTE。 | 开发 |
| **P1** | **配置只读从库/报表库**，杜绝此类大查询直接打到生产主库。 | 架构/运维 |
| **P2** | **评估物化视图/宽表方案**，从根本上消除复杂多表 JOIN。 | 架构 |
| **P2** | **定期历史数据归档/分区**，保持活跃数据规模可控。 | DBA |

---

> **补充说明**：本分析基于 MySQL (或兼容 MariaDB) EXPLAIN 结果。若实际数据库为 Oracle、PostgreSQL 或其他引擎，执行计划差异（如 CTE 物化策略、窗口函数实现）可能导致部分结论微调，但整体瓶颈（缺少索引、DISTINCT 兜底、CTE 重复展开）具有通用性。
