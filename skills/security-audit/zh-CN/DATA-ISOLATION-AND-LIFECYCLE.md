# 数据隔离与生命周期猎捕（Data Isolation and Lifecycle Hunting）
Signals: tenant, account_?id, org_?id, organization_?id, owner_?id, workspace_?id, zone_?id, site_?id, project_?id, team_?id, space_?id, realm_?id, (zone|account)_?tag, soft_?delete, deleted_?at, purge, retention, backup, restore, export_?(job|data|csv), gdpr
Path signals: tenant, account, owner, export, backup, restore, retention, delet

#### 何时使用本文件（When to use this file）

当目标存储多租户或受访问控制的数据、派生搜索/索引/缓存/分析副本、签发对象链接、导出或恢复记录、迁移 schema、或承诺删除/撤销/保留行为时，使用本文件。这个领域跟随一条数据项走遍每个副本和每次状态转换。端点级访问控制用 `ATTACK-CLASSES.md`，提供商级存储策略用 `CLOUD-AND-DEPLOYMENT.md`。

大型目标按主存储、缓存/搜索、对象/块存储、分析/日志、导出/备份、删除/撤销、迁移来拆分。

## 核心纪律（Core discipline，包含进该领域每个 agent 的提示词）

```
- A tenant or owner field on a record is not isolation. Find the query, key, path, policy, or row-level control that enforces it for each read and write path.
- Trace derived copies. Sanitized primary data can become unsafe in search, cache, analytics, export, previews, logs, replicas, and backups with different ACL and retention rules.
- Deletion and revocation are lifecycle contracts. Check current, historical, cached, indexed, exported, restored, and queued copies within the product's stated boundary.
- Privacy or retention preference is not automatically a security vulnerability. Require an explicit data-access boundary or deletion/revocation guarantee and an unauthorized reader or later operation.
- Use `confirmed` for complete source-visible lineage and bounded dummy-tenant tests. Use `needs_validation` when external storage policy, retention, CDN behavior, replica lag, or backup access is unavailable.
```

## 租户与对象隔离攻击类（Tenant and object-isolation attack classes）(subagent_type: `general`)
Signals: tenant, account_id, org_id, owner_id, workspace_id, namespace, zone_id, zone_tag, account_tag, site_id, project_id, team_id, space_id, realm

**缺失租户或所有者强制（Missing tenant or owner enforcement）**
读取、更新、删除、列举、计数或批量查询标识了一个对象，却没有把它绑定到已认证的租户/所有者，或信任请求体字段来提供该身份。比较直接查找、嵌套关系、后台、管理、导入和遗留路径。

**复合键与命名空间冲突（Composite-key and namespace collision）**
缓存键、对象路径、数据库唯一性、搜索文档 ID、临时文件或去重键遗漏了租户或环境。即使应用记录带有各自的所有者，两个主体仍能覆盖或取得同一个逻辑键。

**策略与查询不一致（Policy and query disagreement）**
行级策略、ORM 默认作用域、鉴权过滤器和裸/绕过客户端应用了不同的谓词。检查连接、聚合、别名、视图、事务、`unscoped` 或服务客户端，以及缺少上下文的错误路径。

**Blob 与签名引用越权（Blob and signed-reference overreach）**
对象键、附件 ID、版本 ID、共享链接或签名 URL 允许超出签发主体权限的操作或命名空间，或在底层 ACL 变化后仍然有效。绑定操作、确切的对象/版本、受众、有效期和租户。

## 派生数据与泄露攻击类（Derived-data and disclosure attack classes）(subagent_type: `general`)
Signals: index, search, analytics, trace, metric

**搜索、缓存与索引 ACL 漂移（Search, cache, and index ACL drift）**
主记录的 ACL 或生命周期发生变化，却没有使可搜索的、缓存的、嵌入的、缩略图、RSS、预览或索引副本失效。在检索时与文档摄取和失效一样验证过滤。

**分析、日志、追踪与诊断作为替代读取者（Analytics, logs, traces, and diagnostics as alternate readers）**
私有内容或凭证被发射到访问面更宽、保留期更长或租户混合的系统中。确认数据类别和现实的读取者；字段名、公共标识符和预期策略下仅操作员可见的内容并不足够。

**枚举与聚合预言（Enumeration and aggregate oracles）**
计数、过滤、排序、错误、唯一约束、时序、通知行为或存在性检查泄露受保护的对象或账户状态。要求具体的机密谓词和可观察的区分，而不是一般的响应差异。

## 导出、备份、恢复与迁移攻击类（Export, backup, restore, and migration attack classes）(subagent_type: `general`)
Signals: export, backup, restore, migrat, import, snapshot, replica, region, residency

**导出与备份范围扩大（Export and backup scope expansion）**
导出、快照、可迁移包、报告或备份包含了其他租户、请求者无权访问的对象字段、软删除的数据、秘密值或超出请求者权限的历史。检查选择之后的逐项授权，以及下载最终工件的授权。

**导入与恢复权限扩大（Import and restore authority expansion）**
恢复/导入绕过所有者、schema、ACL、唯一性或校验规则，覆盖既有资源，或在请求者无权写入的租户中重建记录。把归档内容当作不可信来校验，并对最终的操作授权，而不是信任先前的来源。

**迁移默认值与所有权混淆（Migration default and ownership confusion）**
旧记录缺少租户/ACL/生命周期字段，不兼容的 ID 相互冲突，或部分上线使新旧读取者应用不同的默认值。审查回填、双读/双写、兼容、回滚和续传迁移路径。

**备份与复制边界漂移（Backup and replication boundary drift）**
加密密钥、存储账户、跨区域副本、恢复环境或支持快照具有比主数据更宽的身份或租户范围。源码只能确认仓库内的策略；托管访问和保留需要 `needs_validation`。当租户限制数据或密钥可以存储或处理的位置时，每个派生副本（缓存、日志、分析、备份、故障转移、支持导出）都遵守了吗？当允许的区域不可用时，回退路由会把数据发到另一个区域吗？

## 删除、撤销与生命周期攻击类（Deletion, revocation, and lifecycle attack classes）(subagent_type: `general`)
Signals: delete, soft_delete, revok, expire, retention, purge, tombstone

**软删除与墓碑绕过（Soft-delete and tombstone bypass）**
直接查找、搜索、关系遍历、对象链接、后台处理器或恢复忽略生命周期谓词，返回或操作已删除/已撤销的记录。检查软删除的标识符是否能在所有引用消失之前被重新注册。

**过时授权与派生副本使用（Stale authorization and derived copy use）**
成员移除、ACL 更新、同意撤回、秘密撤销或角色降级没有使会话、缓存、订阅、作业或物化数据失效，它们继续为未来的操作授权。每份决策、授权或权限的副本存在于哪里（缓存、副本、下发的配置、token claims、预计算结果）？副本是否保持原判断的每一个条件（地址、时间、范围、套餐）？撤销或降级之后每份副本还能允许多久？副本读取失败或为空必须拒绝。复制存储的每个写入者必须检查该值属于键的所有者。

**保留与排队工作越界（Retention and queued-work overrun）**
删除在主存储中完成，而排队的处理器、重试、导出、分析或生成的工件在承诺的边界之外重建或保留数据。寻找幂等删除和墓碑传播。

**恢复重新引入无效状态（Restore reintroduces invalid state）**
备份、撤销、反删除或副本恢复还原了当前策略不再允许的数据、凭证、成员关系或权限。对恢复的状态重新授权，并重新应用快照之后做出的生命周期变更。

## 更多攻击类（More attack classes）(subagent_type: `general`)

**分页游标绑定（Pagination cursor binding）**
Signals: cursor, pagination, page_token, next_token, continuation
分页游标和续传 token。客户端传回的游标必须受完整性保护或重新校验，并绑定到主体、租户和原始的过滤与排序。行策略和页大小限制必须在每一页都生效，而不仅是第一次查询。

**次级对象引用（Secondary object references）**
Signals: parent_id, target_id, member_id, attachment_id, relation
请求中点名第二个对象（父对象、目标、成员、附件、关联记录）的标识符：每一个都必须在存储或关联之前为调用者加载并授权。对主对象的检查不覆盖它所引用的对象。

**歧义复合键构造（Ambiguous composite-key construction）**
Signals: cache_key, idempoten, dedup, lock_key, composite
为缓存、锁、去重、幂等和对象路径构造键的代码：组成部分必须包含资源类型，并以无歧义的编码连接。大小写折叠、截断、哈希或组成部分内部的分隔符不得使两个租户的键相等。

**泛型标识符解析器（Generic identifier resolvers）**
Signals: global_id, polymorph, slug, alias, node_id
用一个标识符加载任意类型的泛型解析器（全局节点标识符、多态引用、slug 或别名查找）：解析出的类型所对应的对象策略必须在解析出的对象上运行，并带有与该类型的专用路由相同的检查。

**操作员缓存分区与名称复用（Operator cache partition and name reuse）**
Signals: client_pool, cache_partition, recreat, name_reuse, tenant
审视操作员缓存、客户端池，以及租户在删除重建后可以复用的名称。缓存和凭证键必须包含租户、账户和区域。重建的命名空间、项目或资源名不得继承其前身的授权、绑定或记录。

**元数据与文件名泄露（Metadata and filename disclosure）**
Signals: exif, metadata, filename, original_name, originalname, gps
上传、变换、预览、归档和下载代码：原始文件名、内部路径、文档属性、图像位置标签，以及对象键、URL 或头部中的租户前缀。对外表示必须使用不透明名称，变换必须在存储或发布之前剥离不在允许清单内的所有元数据。

**策略标签向派生数据传播（Policy-tag propagation to derived data）**
Signals: classification, consent, purpose, region, retention
携带分类、用途、同意、区域、接收者或保留标签的 schema 字段和事件：跟随它们走过每次变换、复制和派生表。标签必须保持附着，每个导出、分析、支持、模型或处理器汇出点都必须在发布或保留之前检查其当前值。

**从发布数据推断与再识别（Inference and re-identification from released data）**
Signals: anonymi, aggregate, dataset, pseudonym, differential
匿名化数据集、公开发布、聚合报告，以及推荐、嵌入或模型评分端点：被保留的准标识符、小组群、原始置信度值和无限次的重复查询。要求最小队列规模、移除或泛化的准标识符、粗粒度输出，以及每个调用者的查询预算。

**命名空间列举授权（Namespace listing authorization）**
Signals: autoindex, listing, list_objects, prefix, directory
静态文件服务器、代理、桶、注册表和文件共享的配置与列举 handler：自动目录索引和按前缀、版本、标签或目录的列举操作。列举必须默认拒绝、与对象读取分开授权，并且只返回调用者可以看到的名称和元数据。

**崩溃转储与支持包（Crash dumps and support bundles）**
Signals: crash, core_dump, coredump, minidump, support_bundle
崩溃 handler、核心转储设置和支持包收集器：它们捕获哪些内存、文件、配置和数据存储，结果存储到哪里或上传到哪里。要求对持有秘密的进程使用转储过滤或禁用转储、收集前脱敏、私有的文件权限和有界的保留。

**失败或取消后的文件工件（File artifacts after failure or cancellation）**
Signals: partial, cleanup, abort, staging, unlink
上传、解压、转换和导出的错误、取消、替换和重启路径：每个暂存部分、部分树、预览和派生副本都必须被跟踪并由幂等清理移除。任何一个都不得保持可服务，后续操作也不得以同名复用。

**快照与热工作者复用（Snapshot and warm-worker reuse）**
Signals: snapshot, checkpoint, warm, pool, resume
创建和恢复快照、检查点、模板镜像和池化工作者的位置：捕获必须先于秘密和租户状态发生；恢复必须重播种随机性、重新签发凭证和句柄、重新应用当前策略和配额，并从全新的 scratch 开始。

## 通用手法（Universal moves，适用于以上全部）

- 选一条受保护记录，画出主写入、查询、缓存、索引、事件、导出、备份、删除和恢复路径。在每条边上标注主体和租户。
- 通过相同的本地服务方法比较两个虚构租户，然后在 ACL 变更、删除、账户切换和恢复之后重复。不要使用真实用户数据。
- 从绕过客户端、后台作业、迁移、全局唯一性和缓存键开始。这些路径通常遗漏交互式端点所携带的请求级身份。

## 验证规则（Validation rules，在此报告任何发现项之前适用）

1. 说出攻击者或低信任主体、受保护的数据/状态、受影响的所有者/租户、替代副本或操作、以及未授权的泄露或篡改。
2. 同时引用预期的真源策略和遗漏或违背它的路径。确认没有另一层在强制相同的租户/生命周期条件。
3. 用本地虚构租户和非敏感夹具证明跨范围访问或过时的生命周期行为。在最小可观察记录或操作处停止。
4. 若需要外部缓存、对象存储、副本、分析、备份或保留策略，归类 `needs_validation` 并陈述所有者可观察的检查。
5. 只有谱系完整且边界影响具体才返回 `confirmed`。带着确切未解决的存储、ACL、失效、保留或恢复事实返回 `needs_validation`。
