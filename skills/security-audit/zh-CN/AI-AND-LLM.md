# AI、LLM 与 Agent 猎捕（AI, LLM, and Agent Hunting）
Signals: openai, anthropic, llm, prompt, mcp\b, tool_call, tool_use, toolcall, embedding, langchain, chat\.completions, system_prompt
Path signals: llm, prompt, mcp, agent, openai, anthropic

#### 何时使用本文件（When to use this file）

当语言模型参与一个信任敏感的决策时使用本文件：聊天机器人与助手、RAG 管道、持久 agent 记忆、agent/工具调用循环、MCP 服务器与客户端、用不可信输入构造提示词的代码、或消费模型输出并据此行动的代码。重要的数据流是*不可信内容 → 模型或记忆 → 能力、权限或汇聚点（sink）*。

本文件与 `ATTACK-CLASSES.md` 配合使用，而不是替代它。传输、访问控制、查询构造、文件系统使用和输出渲染仍然是普通的信任边界。本文件覆盖模型特有的委派层。按检索、记忆、工具分发、MCP 和输出处理拆分大型目标。

## 核心纪律（Core discipline，包含进该领域每个 agent 提示词）

```
- Prompt injection alone is not a finding. Require a code-level boundary failure: content reaches another principal's context, invokes authority the requester lacks, discloses data they cannot read, or drives a sink they cannot reach directly.
- Model output, memory, tool descriptions, and MCP responses are untrusted inputs. Point to the code that grants authority, trusts output, writes durable state, or feeds a sink.
- A guardrail prompt is not a security boundary. Count only deterministic checks, resource-scoped authorization, isolation, binding, and constrained credentials.
- State the attacker, affected principal, effective execution identity, resource, exact action, authority used, and observable impact. An intentional direct request to use the requester's existing authority is not a delegation defect merely because a model executes it.
- Authorization and action binding are separate controls. Attacker-controlled content that causes an action under an affected principal's valid authority is an action-binding failure when that principal did not intentionally request or approve the exact action.
- Classify every candidate as `confirmed` only after source evidence and bounded local validation establish the boundary and result. Use `needs_validation` when a required provider, deployment, model, renderer, or identity behavior is not observable locally.
```

## 上下文、检索与记忆攻击类（Context, retrieval, and memory attack classes） (subagent_type: `general`)
Signals: embedding, vector, retriev, rag, memory, chunk

**通过检索或摄取内容的间接注入（Indirect injection through retrieved or ingested content）**
攻击者可以写入一个 RAG 文档、被索引的页面、文件、邮件、issue 正文、工具响应或元数据，进入另一个主体的模型上下文。追踪谁能写入每个来源、检索如何限定其范围、谁的会话消费它、以及那里启用了什么能力。分别检查隔离、资源授权和到消费主体意图的绑定。缺陷是缺失的确定性控制，而不是有说服力的文字本身。

**跨会话或跨租户上下文渗漏（Cross-session or cross-tenant context bleed）**
会话历史、embedding、检索结果或提示词缓存的键控范围过宽。验证查询本身和每个缓存键中的租户与 ACL 过滤。如果另一条查询、共享缓存或批处理路径省略了对象上存储的租户字段，它就不是强制。

**持久记忆投毒（Persistent memory poisoning）**
攻击者可控的内容或模型摘要被写入记忆，随后塑造另一个任务、用户或特权会话。审查谁可以创建、更新、合并和删除记忆；其来源与租户范围；低信任观察是否变成持久的指令或事实；以及检索是否区分用户偏好与工具策略。用户有意保存、且只用于该用户自己的有意允许请求的记忆，不是跨边界发现项。

**提示词角色与来源混淆（Prompt role and provenance confusion）**
提示词组装让不可信文本冒充系统消息、先前轮次、工具结果、策略或记忆记录。寻找字符串拼接、无类型历史、调用方可控的角色字段、以及丢失来源标签的序列化往返。确认伪造的来源改变了一个确定性的信任决策，或到达了有意义的能力。

## 工具与行动攻击类（Tool and action attack classes） (subagent_type: `general`)
Signals: tool_call, tool_use, function_call, approv, confirm

**工具参数注入下游汇聚点（Tool-argument injection into a downstream sink）**
模型产出的参数到达 SQL、shell、文件、URL 抓取或特权 API，而没有 handler 侧的验证。把工具 schema 当作输入解析，然后从解码调用到汇聚点跟踪每个字段。结构化输出收窄形状；它不建立授权、安全路径、安全 URL 或查询语义。

**过度代理与混淆代理人权限（Excessive agency and confused-deputy authority）**
agent 使用服务身份或宽泛凭证，而工具 handler 不再检查请求主体对被点名资源的权限。验证有效身份，以及调用者能否通过正常的产品界面执行该确切操作。带强制每用户查询范围的共享凭证不是缺陷。

**行动确认与审批绑定（Action-confirmation and approval binding）**
用户批准了一个被描述的行动，但执行可以使用更改后的参数、不同的资源、不同的主体或更晚的模型轮次。当攻击者可控内容在受害者的有效权限下造成副作用、而受害者没有有意请求或批准该确切行动时，即使泛型授权允许受害者执行它，也存在行动绑定缺陷。审查意图或确认是否绑定了规范化的工具名、完整的参数对象、请求者、目标、金额、有效期和批次成员。检查重试和恢复的会话：一次批准不得授权一个被更改或重复的副作用。

**工具 schema 与分发器不一致（Tool-schema and dispatcher disagreement）**
schema 接受别名、额外字段、重复键、强制转换、嵌套自由格式对象或超范围值，而分发器或 handler 对它们的解释不同。比较 schema 验证、规范化、生成的绑定和 handler 默认值。在值变成资源选择器或安全相关选项之处再次验证。

**无界的委派行动循环（Unbounded delegated action loops）**
一个有界请求可以让重复的花费、发送、变更或外部 API 工作入队，而没有每请求预算、每行动授权、取消或幂等控制。确认对共享成本、配额、其他用户或持久状态的影响。不要通过耗尽服务来测试；使用代码层面的核算和本地有界循环。

## MCP 与子 agent 信任类（MCP and sub-agent trust classes） (subagent_type: `general`)
Signals: mcp, agent, subagent

**子 agent 与 MCP 信任继承（Sub-agent and MCP trust inheritance）**
被委派的任务收到完整的会话、凭证、记忆或能力，而不是所需的最小权限。检查每次调用携带的主体和租户、能力收窄、凭证受众、以及委派结果返回时是否被视为不可信。

**MCP 服务器与工具身份混淆（MCP server and tool identity confusion）**
调用或结果按攻击者可影响的服务器名、工具名、请求 ID、资源 URI 或模型选择的别名路由，而不是已认证的连接和未完成的请求。检查两个服务器能否声称同一工具或资源身份、重连是否改变绑定、以及一个服务器的响应能否满足另一个服务器的待处理调用。

**MCP 元数据与 schema 被当作策略（MCP metadata and schema as policy）**
由 MCP 对端提供的工具描述、资源元数据、提示词、补全提示或 schema 被当作策略或授权来信任。这些字段可以引导模型，但不能授予能力。找到在元数据冲突时仍然权威的确定性允许清单、服务器身份检查和 handler 授权。

## 输出与泄露攻击类（Output and disclosure attack classes） (subagent_type: `general`)
Signals: markdown, system_prompt, completion

**不安全的输出渲染（Insecure output rendering）**
模型输出到达执行中的 HTML、Markdown、模板、URL 或命令汇聚点，而没有汇聚点所需的编码和策略。浏览器渲染时，验证自动加载的资源以及 CSP 或净化（见 `CLIENT-SIDE.md`）；仓库之外的渲染器行为使候选成为 `needs_validation`。

**敏感上下文提取（Sensitive context extraction）**
组装的上下文包含凭证、另一个用户的数据、私有源码或本身授予访问权的策略值，而用户可影响的输出暴露了它们。阅读提示词组装与数据抓取代码。不跨数据边界的泛型指令或行为泄露不是发现项。

## 更多攻击类（More attack classes） (subagent_type: `general`)

**模型工件加载与来源（Model artifact loading and provenance）**
Signals: pickle, torch, checkpoint, safetensors, from_pretrained, huggingface
看每一次对模型、checkpoint、adapter、tokenizer 或模型配置的加载。格式不得在加载时执行代码，远程自定义代码选项必须关闭或隔离，工件必须在下载、缓存、更新、回滚和离线导入中都按摘要固定。

**模型查询访问与推理泄露（Model query access and inference leakage）**
Signals: logprob, logit, probabilit, confidence, predict_proba, fine_tun, finetun
看返回对数概率、logit、置信度分数或 embedding 的推理路由，以及用一个租户的数据调优的模型。租户模型必须只应答该租户，补全不得返回调用者无权读取的训练记录；在模型或其训练数据是调用者无权读取的资产之处，原始分数和无界查询是发现项。

**终端与存储视图输出（Terminal and stored-view output）**
Signals: terminal, ansi, escape_sequence, tty, stdout
看模型或工具输出向终端、日志查看器、管理页、通知或导出的每一次写入。终端控制序列必须被移除或编码，每个存储或二级视图必须在最后一次转换之后应用其自身上下文的编码。

**从文件与媒体提取的通道（Extracted channels from files and media）**
Signals: ocr, transcri, caption, pdf, exif
看喂入提示词的 OCR、转录、字幕、文档解析和元数据提取。每个提取的通道，包括隐藏文本、注释和元数据，必须保留其作为不可信数据的来源标签，随后的任何行动必须通过与其它摄取内容相同的确定性授权。

**生成代码的执行边界（Generated-code execution boundary）**
Signals: eval, exec, interpreter, notebook, sandbox
看每个接收模型生成代码或表达式的求值器、解释器、notebook 或进程调用，包括预览和验证步骤。执行必须等待对确切工件的信任决策，并且必须在没有宿主文件、开放网络或服务凭证的沙箱中运行。

**自动批准规则匹配（Auto-approval rule matching）**
Signals: approv, allowlist, auto_approve, permission, confirm
看让工具调用无需确认即可运行的规则。规则必须匹配执行器所解释的规范形式，使命令链、替换、选项参数和路径别名不能通过前缀或模式匹配。匹配器无法解析的输入必须要求确认。

**工作区提供的 agent 配置（Workspace-supplied agent configuration）**
Signals: hooks, settings, agents, mcp, workspace
看 agent 从仓库或工作区读取的设置、hook、工具或服务器定义、以及指令文件。在该工作区的用户信任决策之前，它们都不得启动进程、扩大权限、更改端点或凭证、或作为指令进入提示词。

**工具定义固定与对端绑定凭证（Tool definition pinning and peer-bound credentials）**
Signals: tool, oauth, mcp, definition, pin
看客户端如何为每个工具服务器存储已批准的工具定义、cookie、令牌和 OAuth 状态。批准必须绑定到定义的内容，并在其变化时重新批准。每个凭证和回调必须绑定到已认证的服务器和用户会话。

**提供商适配器与历史压缩（Provider adapters and history compaction）**
Signals: role, history, summar, truncat, adapter
看提供商适配器、角色映射、消息历史的摘要和截断。每个片段的生产者和角色必须在每次转换之后保留。当提供商缺少原始角色时，工具结果、记忆和用户文本不得被合并进 system 或 developer 片段。

**过滤与策略路径对等（Filter and policy path parity）**
Signals: filter, guardrail, moderation, stream, fallback
看每个确定性输入过滤器、输出过滤器和工具策略。它必须应用于流式、重试、回退模型和错误路径，并且必须求值模型或工具消费的解码形式。调用者的请求或推理参数不得禁用它。

**发往提供商、追踪与训练集的上下文（Context sent to providers, traces, and training sets）**
Signals: trace, langsmith, telemetry, training, dataset
组装上下文的每个目的地：外部模型提供商调用、提示词与补全追踪、评估集、微调数据和工具参数。每个都必须只接收该读取者和该用途被授权的字段，带租户绑定、脱敏、有界保留和随源记录的删除。

## 通用手法（Universal moves，适用于以上全部）

- 先画四张图：每个执行身份、每项能力、每个可写的上下文或记忆来源、每个输出目的地。然后把开头的主体连接到结尾的权限。
- 从有副作用的工具出发，沿分发器、schema、确认、模型上下文、检索和摄取回溯。从持久记忆的读取出发，追踪每个写入者。
- 为同一行动比较直接、入队、重试、恢复、批处理和委派路径。最强的闸门必须在参数最终确定之后、每个副作用之前生效。

## 验证规则（Validation rules，报告此处任何发现项之前应用）

1. 说出越过的边界和可观察的结果：攻击者、受影响的主体或共享资源、执行身份、目标、以及未授权或未经请求的行动或泄露。
2. 混淆代理人权限类主张，证明工具缺少请求者与资源的授权、且攻击者不能正常执行同一行动。行动绑定类主张，则证明攻击者可控内容在受影响主体的权限下造成了一个该主体没有有意请求或批准的行动。有效的泛型授权不能确立该意图。
3. 记忆或检索类主张，引用攻击者可控的写入和之后的跨主体读取或特权决策。没有可达消费者的共享记录是不够的。
4. 行动绑定，确立有意的请求或规范化的已批准对象（若有），并与 handler 使用的对象比较。确认一个本地可观察的未经请求行动、变更、重复或权限变化，而不把测试扩展到有害执行。schema 不一致类，比较规范化后的已验证对象与 handler 的对象。
5. MCP 身份类主张，验证已认证的连接、请求关联、工具命名空间和有效凭证。需要外部服务器身份或部署路由时标 `needs_validation`。
6. 只有完整的源码轨迹和有意义的结果才返回 `confirmed` 发现项。对具体未解决的边界事实返回 `needs_validation`，并说明解决它所需的有界本地或所有者可观察检查。
