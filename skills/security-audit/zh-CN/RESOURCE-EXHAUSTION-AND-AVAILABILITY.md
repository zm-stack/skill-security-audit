# 资源耗尽与可用性猎捕（Resource Exhaustion and Availability Hunting）
Signals: regexp?\b, new RegExp, recurs, alloc, limit, timeout, deadline, max_?(size|len|length|depth|bytes|count|items)\b, decompress, gunzip, zlib, backoff, retries, throttl, quota, concurrency
Path signals: limit, quota, throttl, parser, regex

#### 何时使用本文件（When to use this file）

当不可信的请求、消息、文件、租户状态或 agent 工作可能消耗 CPU、内存、磁盘、连接、worker 槽位、付费 API 或队列容量，或可能使共享服务死锁/崩溃时，使用本文件。该领域区分"源码可评审的可用性漏洞"与"一般性能问题"。绝不通过对共享或在线服务施压来验证。

内存完整性缺陷用 `MEMORY-SAFETY-AND-BINARY.md`，broker 投递逻辑用 `PROTOCOLS-RPC-AND-MESSAGING.md`。可达的致命错误即使底层解析器归属其他文件，其共享影响也归属本文件。

## 核心纪律（Core discipline，包含进该领域每个 agent 的提示词）

```
- Require an input-to-cost path, a missing effective bound, and impact on another user, shared service, safety function, or operator-owned spend. Self-limiting work in the requester's own process is not a service vulnerability.
- A missing rate limit is not enough. Check body/message/file caps, concurrency, queues, deadlines, database constraints, upstream gateways, and per-tenant quotas before calling a path unbounded.
- Do not run stress, saturation, or production tests. Use asymptotic analysis, small boundary fixtures, mocked paid calls, strict local resource limits, and deterministic cancellation tests.
- State attacker cost, service work, persistence, scope, and recovery. One bounded input with superlinear or persistent shared effect is materially different from sustained volume.
- Use `confirmed` for source-visible bounds failures demonstrated safely. Use `needs_validation` when upstream caps, deployed topology, autoscaling, paid quota, or recovery behavior is outside the repository.
```

## 计算放大攻击类（Computational amplification attack classes）(subagent_type: `general`)
Signals: regex, regexp, recurs, decompress, gunzip, inflate, zlib, depth, nested, complexity

**超线性解析、匹配或求值（Superlinear parsing, matching, or evaluation）**
很小的被接受输入驱动灾难性 regex 回溯、嵌套解析、递归校验、符号求值、图遍历、模板展开或对抗性排序/哈希行为。推导被接受的深度/基数与复杂度，然后在本地演示一条有界的增长曲线。

**解压与表示放大（Decompression and representation amplification）**
压缩、稀疏、嵌套、别名或编码输入的膨胀远超被检查的传输或文件大小。在每次展开之后和跨解析器阶段验证限制，包括归档、图像、字体、结构化文档和协议压缩表。

**数据库与下游查询放大（Database and downstream query amplification）**
很小的请求因为查询深度、过滤基数、分页或展开字段未设界而造成宽泛扫描、病态 join、扇出、无界排序/聚合或大量下游调用。确认授权并非有意允许相同的资源范围。

## 资源累积攻击类（Resource accumulation attack classes）(subagent_type: `general`)
Signals: buffer, readall, unbounded, cardinality, tempfile, mktemp, goroutine, cancel

**无界缓冲与基数（Unbounded buffering and cardinality）**
请求体、乱序流、上传、会话、唯一缓存键、指标标签、日志字段、订阅或待处理作业在没有单项和总量限制的情况下累积。找到断连、超时、取消和部分解析时的清理与过期。

**文件描述符、句柄与临时资源泄漏（File descriptor, handle, and temporary-resource leaks）**
畸形或被取消的工作错过清理，残留 socket、文件、数据库游标、定时器、子进程、临时文件或对象引用。确认泄漏经有界的本地迭代可复现，且影响共享池。

**取消后脱管的工作（Detached work after cancellation）**
客户端超时、断连、作业取消或授权失败把控制权交还，但数据库、模型、网络或 worker 工作仍在运行。追踪取消与截止时间在每一层的传播。

## 配额与调度攻击类（Quota and scheduling attack classes）(subagent_type: `general`)
Signals: quota, ratelimit, rate_limit, throttl, limiter, pool, semaphore, priority, concurrency, frame, hpack, qpack, dnssec

**认证前工作不对称（Pre-authentication work imbalance）**
昂贵的解析、密钥查找、密码学运算、解压或外部请求发生在认证和最早的尺寸/速率门禁之前。比较最小请求方开销与共享服务成本，并检查上游限制。对每个"接收方花费大、发送方花费小"的协议帧或记录（流打开与重置、头部 continuation、表更新、要尝试的签名或密钥），每个连接或查询的工作是否有界？当对端永不完成请求时，该界限是否仍然成立？

**配额记账范围与重置缺口（Quota-accounting scope and reset gaps）**
记账使用攻击者可影响的 IP、路由、租户、键前缀、任务 ID 或其他维度，使一个主体的工作逃出其预算，或消耗另一个主体的配额。审查整数溢出、分布式竞态、重试、重连和账户切换。

**Worker、池与优先级饥饿（Worker, pool, and priority starvation）**
低优先级或攻击者控制的作业持有无关用户需要的共享锁、worker、数据库池、事件循环轮次或调度优先级。要求存在绕过队列/并发公平性、或超出截止时间仍占用槽位的路径。

## 失败与恢复攻击类（Failure and recovery attack classes）(subagent_type: `general`)
Signals: retry, retries, backoff, panic, deadlock, fallback, circuit, poison, crash

**可达的致命错误或死锁（Reachable fatal error or deadlock）**
不可信输入在共享进程中触达 `panic`、abort、致命断言、未处理异常、进程退出、锁环或无限循环。确认 supervisor 范围，以及是一个 worker 还是整个服务不可用。重启隔离的 worker 可能降低影响，但不能消除缺陷。

**重试风暴与 fail-open 放大（Retry storm and fail-open amplification）**
超时、依赖错误、部分处理的消息或健康检查失败触发同步或无界的重试，没有抖动（jitter）、上限、熔断或去重。验证一个有界的故障源能制造持续的聚合工作。

**毒记录与队头阻塞（Poison-record and head-of-line blocking）**
一条畸形记录或消息在共享队列、分区、启动扫描、迁移或恢复循环的头部反复失败。审查跳过/隔离策略、offset，以及其他租户是否共享被阻塞的单元。

**不安全的恢复与容量回滚（Unsafe recovery and capacity rollback）**
重启、恢复、后备或清理路径重建无界状态、忽略当前配额，或恢复会立即重复失败的输入。恢复正确性是可用性的一部分。

## 更多攻击类（More attack classes）(subagent_type: `general`)

**推理工作量界限（Inference work bounds）**
Signals: inference, embedding, tokeniz, max_tokens, batch, gpu
查看每个推理、embedding 和分词入口。限制必须对每个主体和全局限定 token 数、输出长度、批大小、历史长度和并发加速器使用。请求不得加载任意模型，取消必须释放 worker 和加速器内存。

**GraphQL 展开执行成本预算（GraphQL expanded-execution cost budget）**
Signals: graphql, complexity, depth, alias, fragment
GraphQL 的深度、复杂度和速率限制。预算必须按展开执行计数：别名、fragment 展开、指令、变量驱动的列表大小、多操作和 HTTP 批处理数组，并且必须在 resolver 运行之前强制。只有深度限制、或按 HTTP 请求计数的限制，都不能限定工作量。

**计量与预付资源预留（Metering and funded-resource reservation）**
Signals: meter, usage, credit, trial, quota, billing
计量和预付操作（用量计数、试用、额度、创建的资源）：预留必须是原子的，并以规范的计费主体、单位和周期为键；每个已提交的效果必须发出一条幂等的用量记录；调整必须做符号检查；每条失败和取消路径都必须释放。

**成本与花费放大（Cost and spend amplification，配额与调度类下新增）**
Signals: billing, spend, cost, metered, egress, budget
每次对计量服务（模型、消息、渲染、serverless、出站流量、存储）的调用：付费主体必须稳定且经过授权，且对单位、输出尺寸和花费的每主体与总量的硬上限必须在调用之前生效，并覆盖重试、子工作和脱管工作。

**网络与响应放大（Network and response amplification，计算放大类下新增）**
Signals: udp, amplif, reflect, broadcast, multicast, recipients
无连接或未认证的应答者：在源地址通过验证之前，响应不得超过请求的尺寸。请求方选择的收件人列表、订阅和通知链：必须存在收件人授权、扇出上限、去重、环检测和每主体出站配额。

**优雅降级绕过（Graceful-degradation bypass，配额与调度类下新增）**
Signals: shed, brownout, admission, overload, degrad
负载 shedding、brownout 和准入代码：决策必须在最终共享 sink 处基于规范的工作负载身份运行。替代路由、内容协商、绕过缓存的参数和 fail-open 状态不得触达全成本路径，优先级或层级必须来自已认证的授权而不是请求字段。

**崩溃循环与重启放大（Crash-loop and restart amplification，失败与恢复类下新增）**
Signals: restart, liveness, readiness, probe, supervisor
Supervisor 配置、编排器重启策略和存活/就绪探针：重启必须有退避和预算，持久触发源（持久化作业、配置、重放的记录）在有界次数的失败后必须被隔离，探针必须容忍有界的预热而不是重启 worker。

**分层重试与后备限制（Layered retries and fallback limits，扩展"重试风暴与 fail-open 放大"）**
Signals: retry, retries, backoff, fallback, attempts
一条调用路径上每个会重试的层（客户端库、handler、队列、工作流、supervisor）：必须由单一所有者或总尝试-时间预算限定各层的乘积。依赖失败时采取的后备必须保持主路径的限制。

**活锁、丢失唤醒与租约环（Livelock, missed wakeup, and lease cycles，扩展"可达的致命错误或死锁"）**
Signals: lease, mutex, condvar, deadlock, wakeup
请求可达的锁、租约、事务和条件变量代码：获取必须遵循全局顺序或带有截止时间，冲突重试必须退避以免活锁，等待者在唤醒之后必须重新检查谓词，分布式租约必须过期并带有恢复路径。

**运行拆除完整性（Run teardown completeness）**
Signals: teardown, kill, cgroup, process_group, cancel, cleanup
沙箱化运行的每条退出路径（正常、超时、取消、断连、崩溃、启动失败）：必须杀死整个进程组或 cgroup 并等待它、关闭描述符、吊销运行凭证，并在 worker 被报告为空闲或复用之前删除 scratch。

**客户代码执行计量（Guest execution metering）**
Signals: fuel, wasm, guest, sandbox, deadline
为提交的代码设置的限制：fuel 或截止时间、内存、表、栈、进程、描述符、磁盘和输出。每个编译层和宿主调用都必须计费，限制不得在重入或重试时重置，引擎自身的记账必须有内核强制的单次运行限制兜底。

**计量执行预算与 revert 阻塞（Metered-execution budget and revert blocking）**
Signals: gas, revert, payout, payable
在按事务执行预算下运行的循环、批执行器和支付路径：对调用方增长的集合的迭代必须有界或分页，一个 revert 的接收者或条目不得阻塞其他条目（基于拉取的提款或失败隔离），赞助的手续费必须按主体计量。

## 通用手法（Universal moves，适用于以上各类）

- 制作输入到资源的表格：最早被接受的尺寸/基数、认证之前的工作、下游扇出、持久化、共享池、限制与清理的所有者、恢复方式。
- 比较总量限制与单对象限制。一万个合法的一字节条目可以躲过单消息上限，同时耗尽租户级或进程级状态。
- 只在带有严格 CPU/内存/时间限制和小增长点的隔离夹具中验证。模拟外部和付费调用，一旦观察到缺失的界限或取消即停止。

## 验证规则（Validation rules，报告本领域任何发现项之前必须执行）

1. 具名不可信输入、请求方开销、服务放大或保留的资源、共享爆炸半径和恢复方式。没有具体共享影响的缺失限制属于加固。
2. 确认没有源码可见的上游、解析器、队列、租户或框架界限阻止该路径。未知的已部署控制用 `needs_validation`。
3. 超线性行为：确立被接受的复杂度和有界的本地增长。泄漏：展示清理本应发生之后仍可复现的滞留。致命路径：识别进程/supervisor 隔离。
4. 按请求方开销低、未认证可达、跨租户范围、持久化和恢复差来排优先级；不要用可用性影响来验证。
5. 只有具备安全的本地证明和有意义的共享效果才返回 `confirmed`。返回 `needs_validation` 时给出所有者必须检查的确切上游限制、拓扑、配额或恢复观察。
