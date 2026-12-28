# 协议、RPC 与消息传递猎捕（Protocols, RPC, and Messaging Hunting）
Signals: grpc, protobuf, rpc\b, thrift, capnp, queue, kafka, nats\b, amqp, rabbitmq, pubsub, sqs\b, webhook, websocket, graphql, consumer, producer, subscri
Path signals: \.(proto|thrift|graphqls?|gql|avsc|capnp)$, rpc, queue, webhook, consumer

#### 何时使用本文件（When to use this file）

当目标使用 gRPC、GraphQL 传输、Cap'n Proto、Thrift、Protobuf、自定义二进制协议、流式 RPC、webhook、broker、队列、pub/sub 或事件总线时，使用本文件。它覆盖对端身份、逻辑消息解释、路由、重放、排序与交付语义。解析器的内存安全用 `MEMORY-SAFETY-AND-BINARY.md`，HTTP 组帧用 `WEB-PROTOCOL-AND-AUTH.md`，可用性影响用 `RESOURCE-EXHAUSTION-AND-AVAILABILITY.md`。

按生产者/消费者对、外部/内部对端角色、同步 RPC、流式与异步消息路径拆分大型系统。

## 核心纪律（Core discipline，包含进该领域每个 agent 提示词）

```
- "Internal" is not authentication. Name the peer identity at every hop and show how it becomes the application principal used for authorization.
- Schema validation proves message shape, not provenance, resource authority, ordering, or safe values. Follow decoded fields to policy and side effects.
- Broker guarantees and application guarantees differ. Write down retry, ordering, acknowledgement, deduplication, and transaction behavior before evaluating state changes.
- Parser disagreement requires two concrete consumers, schema versions, or wire representations and one security-relevant divergent value.
- Use `confirmed` for source-complete paths plus bounded local producer/consumer tests. Use `needs_validation` for broker ACL, service-mesh identity, topic attachment, or compatibility behavior outside the repository.
```

## 组帧、schema 与解释攻击类（Framing, schema, and interpretation attack classes） (subagent_type: `general`)
Signals: protobuf, proto, unmarshal, deserializ, envelope, oneof, varint, canonical

**消息边界与规范化不一致（Message boundary and canonicalization disagreement）**
组件在长度、压缩、重复字段、未知字段、编码、数值宽度、规范化或信封/正文优先级上不一致。比较生成的解析器与自定义解析器、网关、语言绑定和版本转换器。确认解码之后哪个主体、资源或操作出现了分歧。

**联合、枚举与默认值混淆（Union, enum, and default confusion）**
未知变体、缺失的判别式、零值、默认权限或兼容映射到达了假设已验证分支的代码。审查穷举分发、默认分支，以及旧消费者如何解释新增的字段。

**信封与载荷身份错配（Envelope and payload identity mismatch）**
授权使用看似可信的路由或信封元数据，而 handler 作用于正文中冲突的租户、账户、主体、对象或发送者。识别哪个来源是权威的，并确保客户端不能覆盖它。

## RPC 身份与授权攻击类（RPC identity and authorization attack classes） (subagent_type: `general`)
Signals: grpc, rpc, interceptor, stream, peer, resolver

**拦截器与方法路径不一致（Interceptor and method-path inconsistency）**
一个 authn/authz 拦截器只作用于 unary 方法，而不作用于流、反射、健康检查、网关转码路径、兼容服务或流中的单条消息。把每个注册和路由对同一操作进行比较。

**对端身份到应用主体的混淆（Peer identity to application-principal confusion）**
mTLS、工作负载身份、bearer 元数据、转发身份或 broker 凭证认证的是通道，而由调用方可控的字段选择用户或租户。通道身份与声称的主体必须由确定性策略绑定。

**逐项与流式授权缺口（Per-item and streaming authorization gaps）**
一个流、订阅、批次或批量消息只授权一次，随后的条目点名不同的资源，或在角色、成员资格或令牌被撤销之后继续。重新检查权限可能发生变化的位置，并把订阅绑定到其原始主体。

**回调与回复关联混淆（Callback and reply-correlation confusion）**
可预测、复用或跨租户的关联 ID 使一个响应、webhook、取消或确认能满足另一个调用者的待处理操作。把每个未完成的请求绑定到已认证的对端、租户、操作和生命周期。

## Broker 与队列隔离攻击类（Broker and queue isolation attack classes） (subagent_type: `general`)
Signals: queue, topic, broker, kafka, nats, amqp, rabbitmq, sqs, pubsub, subscri, dead_letter

**主题、路由键与订阅范围缺口（Topic, routing-key, and subscription scope gaps）**
发布者或订阅者能选择另一个租户的主题、通配符、消费者组、分区、回复队列或死信路由。在可见处检查 broker 强制的 ACL，以及应用侧的命名空间构造。载荷内的租户文本不是隔离。

**死信、重试与诊断性泄露（Dead-letter, retry, and diagnostic disclosure）**
路由到死信队列、错误主题、追踪或运维视图的消息包含秘密或跨租户载荷，而更低信任的消费者可以访问它们。在失败路径上审查策略与脱敏，而不只是正常交付。

**不可信生产者被当作控制面（Untrusted producer treated as control plane）**
一个消息体可以自称为管理事件、提供商回调、复制记录或迁移指令，而没有独立认证的生产者和事件类型。在特权处理之前验证签名以及来源/账户/受众绑定。

## 重放、排序与事务攻击类（Replay, ordering, and transaction attack classes） (subagent_type: `general`)
Signals: idempoten, dedup, replay, ack, nack, redeliver, sequence

**重复交付与幂等性缺口（Duplicate delivery and idempotency gaps）**
重试或重新交付重复了一个副作用，因为去重缺失、发生在变更之后、或使用的键在租户或操作之间碰撞。确认 broker 的交付模型和并非天然幂等的那个副作用。

**乱序与过期消息接受（Out-of-order and stale message acceptance）**
更旧的状态、已撤销的成员资格、已取消的工作或 step-up 之前的授权在更新的状态之后到达并覆盖它。审查序列/版本检查、墓碑、分区变更和恢复/重放工作流。

**确认/提交顺序缺陷（Acknowledgment/commit ordering defects）**
确认发生在持久提交之前并丢失安全相关的工作，或提交发生在不可靠的确认之前并重复一次变更。评估事务性 outbox/inbox 行为和故障恢复。

**部分多消费者转换（Partial multi-consumer transitions）**
多个消费者共同实现一个授权或业务转换，但重试和部分失败只留下一部分被提交。识别必须原子地成为持久的不变式，或以当前授权补偿。

## 更多攻击类（More attack classes） (subagent_type: `general`)

**GraphQL resolver 与字段授权（GraphQL resolver and field authorization）**
Signals: graphql, resolver, dataloader, federation, node
每个 GraphQL resolver，包括嵌套字段、node 或全局标识符查找、federation entity resolver、data-loader 批处理函数和变更（mutation）返回对象。每个都必须为具体对象和字段向调用者授权；只在根字段检查、或键中不含主体的 loader 缓存，都是不够的。

**对精确接收字节的 webhook 签名（Webhook signature over exact received bytes）**
Signals: webhook, signature, hmac, raw_body, verify
Webhook handler 及其之前的 body 解析中间件。签名必须在解析或分发之前，对原始接收的字节（包括时间戳）验证，密钥按端点或账户配置选择。对已解析、已解码或重新序列化的 body 验证是不够的。

**流恢复与重放绑定（Stream resume and replay binding）**
Signals: last_event_id, resume, reconnect, event_source, sse, subscription
事件流与 socket 的恢复输入：last-event 标识符、恢复令牌、存储的订阅状态。重连时服务器必须重新认证、检查当前权限，并把恢复位置绑定到同一主体、租户和过滤器。重放的事件需要与实时事件相同的逐事件授权。

**Schema 与描述符元数据暴露（Schema and descriptor metadata exposure）**
Signals: introspection, reflection, playground, graphiql, schema
GraphQL introspection、验证错误中的字段建议、交互式控制台、federation 服务定义字段和 gRPC 反射注册。每个都必须在每个端点和监听器上按环境与主体门控。只有当随后存在受保护的 schema 事实或授权不足的被发现操作时才报告。

**认证方法协商与服务器证明（Authentication-method negotiation and server proof）**
Signals: sasl, mechanism, negotiat, scram, handshake
协议握手与登录选择器中的认证方法协商：服务器必须以所需的保证级别从自己的允许清单中选择，绝不只凭对端的提议，并且必须拒绝匿名或更弱的机制。客户端在发送凭证或信任会话之前必须验证服务器的证明。

**链路层与配对状态机（Link-layer and pairing state machines）**
Signals: bluetooth, ble, pairing, zigbee, frame
链路层与配对帧 handler：每个在状态变更前必须检查当前状态、对端和完整性保护；保护开始后必须拒绝明文帧；重放计数器必须在复位后存活；配对方法必须满足配置的最低要求，存储的绑定必须保持与其对端绑定。

**现场总线协议的功能与对象授权（Field-protocol function and object authorization）**
Signals: modbus, dnp3, opcua, bacnet, function_code, plc
现场总线协议服务器与网关中的功能码和对象分发：分发之前，默认拒绝策略必须为每个功能、地址范围、目标单元和操作模式向已认证的来源授权；网关必须保留调用者身份；协商降级到未认证模式必须被拒绝。

**连接状态机的顺序强制（Connection state-machine sequence enforcement）**
Signals: connection_state, command, handshake, ftp, smtp, imap
协议守护进程中的连接状态：列出每种消息类型和接受它的状态。每个命令 handler 必须检查其自己连接的已认证状态；错误、超时、流水线化、升级和恢复路径必须重置或重新验证该状态，并拒绝任何未列出的顺序。

**已验证字节与被消费对象（Verified bytes versus consumed object）**
Signals: verify, mac, signature, unmarshal, envelope
消息上的签名或 MAC 验证，连同喂给路由和 handler 的解码：被验证的字节必须正是被解析的字节，由同一个解码器完成，验证与使用之间没有重新序列化、第二次解析或未签名的兄弟字段。

**版本协商与降级回退（Version negotiation and downgrade fallback）**
Signals: version, negotiat, downgrade, handshake, fallback
握手、能力和版本协商代码及其降级重试分支：提供和选定的值必须由握手认证，两个角色都必须强制配置的最低版本，协商失败必须关闭连接而不是以更弱的模式重试。

**邮件发送者、中继与退信权限（Mail sender, relay, and bounce authority）**
Signals: smtp, mail, relay, bounce, dkim, spf, dmarc
邮件提交、中继、转发和退信 handler：把已认证的提交者与信封发送者、头部发送者和中继目的地进行比较。每一跳都必须拒绝裸换行和嵌入的命令，只在已认证范围内中继，且绝不把发件人验证结果或退信内容当作授权。

**解析器应答匹配与缓存准入（Resolver answer matching and cache admission）**
Signals: dns, resolver, txid, bailiwick, answer
解析器、stub 和名称缓存代码：一个应答在被缓存之前，必须以不可预测的标识符、来源和问题匹配一个未完成的查询；被查区域之外的记录必须丢弃；搜索后缀展开和别名链不得把内部名称变成外部控制的名称。

**复制状态机确定性（Replicated state-machine determinism）**
Signals: consensus, raft, block, vote, validator
复制状态机中的块、交易和投票验证：每个检查都必须在任何状态变更或投票之前完成，采用一种规范编码，准入与执行时相同的限制，版本门控的分叉规则，且结果不依赖 map 顺序、浮点、时钟或平台。

**跨链来源、最终性与单次消费（Cross-chain origin, finality, and single consumption）**
Signals: bridge, cross_chain, relayer, finality, chain_id
跨链消息 handler：发送者身份必须来自已认证的桥上下文，并绑定源链、对端合约、发送者和版本；证明必须在文档记载的最终性上匹配已验证的根和当前签名者集合；消息标识符必须在效果之前被原子地标记为已消费。

## 通用手法（Universal moves，适用于以上全部）

- 为每个消息族画出 生产者 → broker/传输 → 网关 → 消费者 → 存储。每一跳记录已认证的对端、权威的租户/资源字段、验证和副作用。
- 把同一个小夹具喂给仓库内每个 schema 版本或语言绑定。测试重复、缺失、未知、边界、重放和乱序消息，而不产生负载。
- 比较正常、重试、死信、重放、迁移、反射、流和网关转码路由。安全策略必须在传输变化后依然成立。

## 验证规则（Validation rules，报告此处任何发现项之前应用）

1. 说出真实的生产者或对端、被接受的消息、已认证的通道身份、受影响的主体/资源、以及未授权的变更或泄露。
2. 分歧类主张，引用两个解析器/消费者和分歧的解码值。任一侧的安全拒绝都阻止确认。
3. 重放/顺序类主张，确立实际的交付保证，并用有界的本地/内存传输复现不变式失败。
4. 授权与隔离类，验证源码中可见的所有拦截器、broker ACL、网关和消费者层。外部挂载使候选成为 `needs_validation`。
5. 只有在完整的消息生命周期和观察到的有意义结果时才返回 `confirmed`。返回 `needs_validation` 时给出所需的确切 broker、服务身份、路由或交付事实。
