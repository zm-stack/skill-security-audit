# 攻击类（Attack Classes）

#### 攻击类——基于 Phase 1 选择与拆分（Attack classes — choose and split based on Phase 1）

选择与应用类型相关的攻击类。并非每个类都适用于每个代码库。下面的清单只是起点；从 Phase 1 补充应用特有的类，大型代码库按子系统拆分。把工作表述为发现、验证、修复漏洞并排定优先级。验证只限于源码评审和有界的本地夹具；不开发 payload 链、不在在线服务上测试可用性、不在共享环境中采取行动。

只有当源码证据和有界验证确立了完整的边界和有意义的结果时才使用 `confirmed`。当某个具体的部署、提供商、平台、身份或运行时事实不可得时使用 `needs_validation`；说出缺失的事实，以及能解决它的安全的所有者可观察或本地检查。

> **原生/二进制/内核目标**（C/C++/Rust-unsafe、内核模块、解析器与解码器、FFI、并发运行时、二进制加载器、JIT、固件）：使用 [MEMORY-SAFETY-AND-BINARY.md](MEMORY-SAFETY-AND-BINARY.md) 中的内存安全、整数/ABI、并发、二进制加载器和特权接口类。
>
> **AI / LLM / agent 目标**（聊天机器人、RAG、持久记忆、工具调用 agent、MCP 服务器/客户端、提示词拼装或模型控制的动作）：使用 [AI-AND-LLM.md](AI-AND-LLM.md) 中的上下文、记忆投毒、动作绑定、工具 schema、MCP 身份和输出类。
>
> **HTTP、web 与身份目标**（普通 web 应用、API、反向代理、CDN、网关、自定义 HTTP 解析器、会话、CSRF、JWT、OAuth/OIDC、SAML、MFA、passkey、账户恢复/关联、API 密钥或 mTLS）：使用 [WEB-PROTOCOL-AND-AUTH.md](WEB-PROTOCOL-AND-AUTH.md)。
>
> **客户端与浏览器目标**（SPA、浏览器扩展、嵌入式 webview、service worker、浏览器存储、跨窗口消息、CORS、WebSockets 或 DOM 渲染）：使用 [CLIENT-SIDE.md](CLIENT-SIDE.md)。
>
> **供应链与发布目标**（依赖解析、生成的输入、CI、发布/签名/晋升、更新、插件或扩展）：使用 [SUPPLY-CHAIN-AND-RELEASE.md](SUPPLY-CHAIN-AND-RELEASE.md)。
>
> **云与部署目标**（IAM、基础设施即代码、容器/Kubernetes、服务网格、serverless/边缘、ingress、提供商事件或运行时配置）：使用 [CLOUD-AND-DEPLOYMENT.md](CLOUD-AND-DEPLOYMENT.md)。
>
> **协议、RPC 与消息目标**（gRPC、GraphQL 传输、Protobuf/Cap'n Proto/Thrift、自定义协议、队列、broker、pub/sub、webhook 或流式 RPC）：使用 [PROTOCOLS-RPC-AND-MESSAGING.md](PROTOCOLS-RPC-AND-MESSAGING.md)。
>
> **资源耗尽与可用性目标**（不可信工作可消耗共享的 CPU、内存、磁盘、连接、worker、队列、配额或运营方承担的费用）：使用 [RESOURCE-EXHAUSTION-AND-AVAILABILITY.md](RESOURCE-EXHAUSTION-AND-AVAILABILITY.md)。
>
> **数据隔离与生命周期目标**（多租户存储、缓存/搜索、对象关联、分析、导出/备份、迁移、删除、保留或恢复）：使用 [DATA-ISOLATION-AND-LIFECYCLE.md](DATA-ISOLATION-AND-LIFECYCLE.md)。
>
> **桌面、移动与本地 IPC 目标**（原生应用、deep link、webview 桥、导出组件、特权 helper、本地守护进程、Unix socket/XPC/Binder/D-Bus）：使用 [DESKTOP-MOBILE-AND-LOCAL-IPC.md](DESKTOP-MOBILE-AND-LOCAL-IPC.md)。

**注入（Injection）** (subagent_type: `general`)
从入口点到危险 sink 追踪不可信输入。什么算"危险 sink"取决于应用：
- Web 应用：SQL 查询、HTML 输出、shell 命令、模板引擎、文件路径、HTTP 重定向、反序列化
- 库：任何未经验证就处理调用方所供数据的函数——缓冲区操作、解析器、格式化字符串
- CLI 工具：shell 命令构造、文件路径处理、环境变量插值
- 服务：查询构造、消息序列化、日志注入、LDAP/XPATH 查询
- 客户端（浏览器/JS）：DOM XSS、原型污染、`postMessage`/origin 信任及其他浏览器侧类——由选定的 [CLIENT-SIDE.md](CLIENT-SIDE.md) 配套块覆盖

不要停在明显的直接路径上。寻找间接注入：数据被安全存储，随后被不同的代码取出并用于危险上下文。寻找通过字段名、键、头部和元数据的注入——而不只是值。寻找对二级系统（日志、缓存、搜索索引、分析）的注入。

**访问控制（Access control）** (subagent_type: `general`)
验证调用方不能做其权限之外的事。不止检查权限检查是否存在——验证它们通过*正确的*机制为*正确的*资源检查了*正确的*权限：
- 是否存在通往同一状态变更、却检查另一个（更弱的）权限的路径？
- 请求体中的字段能否覆盖权限系统本想限制的内容？
- 是否有只把守认证却忘了授权的端点？
- 同一资源是否有多个访问路径而检查不一致？
- 批量/批次/导出/导入操作呢——它们是否逐项强制权限？

复杂访问模型可拆分为认证绕过与授权逻辑两个独立 agent。

**资源与文件处理（Resource and file handling）** (subagent_type: `general`)
- 路径穿越（在预期目录之外读写）——包括通过符号链接、编码序列和空字节
- SSRF（让应用抓取攻击者控制的 URL）——包括通过重定向、DNS rebinding 和 URL 解析器差异
- 不安全的反序列化、压缩包解压（zip slip）、临时文件处理
- 内存安全（如适用）：缓冲区溢出、use-after-free、整数溢出
- 文件操作上的竞态（检查与使用之间的 TOCTOU）

**密码学与秘密（Cryptography and secrets）** (subagent_type: `general`)
- 安全关键值（令牌、密钥、nonce）的弱随机性
- 硬编码秘密，以及日志、错误消息、URL 或客户端可见响应中的秘密
- 损坏的密钥派生、缺失的 HMAC 校验、nonce 重用
- 秘密比较上的时序侧信道
- 密码原语误用（ECB 模式、无认证加密、静态 IV 等）
- 密码操作失败时会发生什么？错误路径是否回退为无密码？

**业务逻辑（Business logic）** (subagent_type: `general`)
手工猎捕逻辑错误：标准扫描器找不到它们，而它们产出高影响发现项。对每个主要工作流：
- **状态机违反**：能否跳步？能否回退？能否到达无效状态？重放已完成的流程会怎样？部分失败呢——3 步中的第 2 步失败时，第 1 步是否回滚？
- **有业务影响的竞态**：产生无效状态的并发操作（双花、双批准、丢失更新）。聚焦非原子地先检查后行动的操作。
- **数值/数量操纵**：负值、零值、溢出、精度丢失、字符串与数字之间的类型强制。
- **访问边界违反**：不是"权限检查是否存在"，而是"它是不是业务规则要求的正确检查？"对一个操作的输入，能否绕过对另一个操作施加的限制而达到同样效果？
- **隐式信任假设**：来自存储、配置、其他组件或插件的数据因"进来时验证过"而被当作安全。如果写入它的是另一条代码路径呢？
- **基于时间的逻辑**：过期检查、调度、限流窗口、时钟偏移。在精确的边界时刻会发生什么？组件之间的时区差异呢？
- **计划与权益**：每个付费功能、附加项和数量限制，是否在闸门处读取当前的服务端权益、数量用一次原子检查？降级、取消、席位转移或支付失败，是否终结该授权的每一份副本？
- **默认与回退行为**：配置缺失时的安全态势如何？功能开关关闭时？依赖不可用时？系统迁移中途呢？

**功能滥用与数据泄露（Feature abuse and data leakage）** (subagent_type: `general`)
合法功能被用于非预期目的。寻找设计中的缺陷，而不只是代码中的：
- **导出/备份即渗出**：低权限用户能否触发包含其访问级别之上数据的导出、快照或备份？能否导出其他用户的数据？导出是否包含已删除/草稿/私密内容？本应清除的修订历史？
- **导入/恢复即注入**：导入能否覆盖现有数据？能否创建绕过正常验证的记录？能否向用户无写权限的集合注入内容？它是否遵守与 UI 相同的权限模型？
- **搜索/过滤/排序即预言机**：搜索查询能否揭示用户无法直接访问的内容是否存在？过滤参数能否让用户探测其不应知道的状态、角色或字段？按隐藏字段排序能否通过结果顺序泄露其值？
- **通过副作用枚举**：错误消息在"不存在"和"无权限"之间是否不同？响应时间呢？响应大小？HTTP 状态码？能否通过密码重置、邀请或注册流程枚举用户？
- **预览/草稿/预演泄露**：预览令牌是限定于单个条目，还是解锁更广的访问？草稿内容能否通过搜索、RSS 订阅、sitemap 或 API 列表端点被发现？缓存头能否导致 CDN 公开服务私密内容？
- **通知/webhook 即 SSRF**：用户能否设置由服务器抓取的通知 URL、webhook URL 或回调 URL？是否对照内部网络校验？重定向之后呢？

**链式漏洞与信任边界（Chained vulnerabilities and trust boundaries）** (subagent_type: `general`)
单独被允许或被容纳的行为，当另一个组件或生命周期步骤依赖更强的保证时，可能成为漏洞：
- **多步边界失败**：映射低权限主体可以读、写、调用和保留的内容，然后只把具体的输出连接到后续的信任决策。确认每个前置条件，不假设下游效果。
- **跨组件信任缺口**：组件 A 验证输入并传给组件 B。比较 A 产生的确切保证与 B 假设的保证，包括截断、类型强制、规范化、租户范围和插件/扩展访问。
- **二阶使用**：存储时安全的数据在后续上下文中可能变危险。字段名变成 JSON 路径，slug 变成文件路径，转义过的文本进入原始渲染，存储的字符串变成 URL、正则、模板或策略表达式。
- **范围与能力增长**：令牌、API 密钥、插件、OAuth、MCP 或 AI 能力在委派、刷新、缓存、角色变更或组合之后变宽。说出结果主体不应拥有的具体操作。
- **时序与顺序**：评审 setup、迁移、软删除、撤销/缓存过期、检查/使用、验证/消费这些窗口。报告前确认过期状态确会被接受。
- **回滚与恢复**：undelete、restore、修订回滚和取消必须应用当前的所有权、验证和授权。确认恢复出来的是哪个无效状态。
- **可信跳设置的值**：对代码视为由可信组件设置的每个头部、元数据字段、上下文值、claim 或源地址，找到设置它的组件，以及它不会被设置的路径。客户端、租户代码、上游响应、经系统的回环或 rewrite 能否先设置它？网络位置不是认证。

**缺失与不均的控制（Absent and uneven controls）** (subagent_type: `general`)
其他类从存在的代码出发：一个 sink、一个检查、一个原语。这一类从必须存在却不存在的控制出发，或一条路径应用而另一条不应用的控制出发。这样的代码没有一行看起来是错的，所以读者可能读完全文件而一无所报。读实现之前，先写下入口点或选项必须具备的控制。然后找到施加每项控制的那一行：
- **同类比较**：列出做同类工作的 handler、方法、消息类型或包装器。比较各自的检查：认证、授权、验证、清洗或包装、大小限制、尝试限制。是否有一个同类的检查比其他少？是否有一个方法或类型是在控制写就之后添加、从未纳入其下？
- **一个选项，每条路径**：对每个为安全而存在的选项（代理、名称解析、TLS 设置、主机允许清单、重定向限制、超时、严格或沙箱模式），列出每条传输、协议版本、重定向、重试、回退和快速路径。选项是否到达每一条？它在选项对象的复制、合并、克隆或序列化之后是否存活，包括序列化器丢弃的值（函数、类实例、未知键）？
- **通往同一效果的每条路径**：列出到达受保护效果的每种方式：每个主机名和别名、默认平台名、预览或版本 URL、端口、协议、API 版本、rewrite 目标、内部调用和直接 origin。每条路径是否通过同样的认证、策略和限制，并在代码最终收到的请求上求值？
- **比请求活得长的状态**：模块变量、单例、缓存、带会话设置的连接池、异步上下文、预热 worker。一个请求的身份、头部或租户数据能否留在那里并到达下一个请求？为一个请求设置的身份必须在每个出口（包括错误）被清除。不在请求内运行的 handler（定时器、计划任务、队列消费者、socket 事件）：它的主体从哪里来？
- **认证之前的工作限制**：什么限制了登录、令牌、码或重置检查的失败尝试？在调用方已知之前，什么限制了 body、消息或帧的大小、条目数量和嵌套深度？说出缺失的限制所保护的秘密或资源。
- **来自对端的值对本端状态**：对端发送的标识符、索引、长度、序列号和状态名。每一个是否对照本端创建、拥有或在当前状态中期望的值检查过？从服务器读数据的客户端，与从客户端读数据的服务器同样需要这些检查。
- **到达解释器的名称**：由请求选择的排序列、字段名、表、操作符、方向、头部名或格式。值的转义不保护名称。名称在进入查询、路径、模板或命令之前，是否对照已注册名称的集合检查过？
- **安装与首次运行路径**：安装器、首用户或 bootstrap 端点是否在一个步骤里判定"尚未设置"、然后在另一个步骤里行动？两个请求能否都通过该判定？设置完成之后，该端点是否在到达它的每条路由上都被关闭？
- **为可信输入写的 helper**：为操作员输入（命令行、本地配置、环境变量）编写的解析器、展开器、加载器或合并函数常有便利功能：从进程环境展开、文件包含、插值、通配匹配。同一个 helper 是否被用于来自包、镜像、manifest、仓库、请求或对端的数据？说出不可信一侧随后控制的便利功能。
- **授予被调用方的权限**：子进程、插件、hook、模板或沙箱代码从父进程得到什么：环境、打开的描述符、凭证、工作目录、全局变量？把它得到的与它需要的做比较。
- **同一形式上的检查与使用**：一个值是否以一种形式（原始、编码、大小写混合、未规范化）被比较、匹配或验证，而以另一种形式被使用？序列化器的输出解析回来是否得到同一结构？引用两行代码：检查那一行，和后续的解码、规范化、解析或序列化步骤。当两个组件对同样的字节做决定（检查器和解析器、签名者和解析器、策略匹配器和路由器、缓存和应用）时，它们对重复键、编码、大小写、Unicode 形式、分隔符以及空或尾随部分是否一致？超出检查限制的内容或解析不了的内容必须被阻断，而不是放行。
- **被过滤属性的间接到达**：过滤器或清洗器一次检查一个元素、键或节点。另一个元素能否设置、指向、别名或引用被过滤的属性（动画或绑定目标、引用、include、原型、重定向）？
- **失败路径**：当检查抛错、超时、得到缺失或空值、或失去其后端存储（缓存、数据库、远程服务）时，代码是否拒绝？找到安全决策上的每个 `catch`、默认值和提前返回，以及调用方得到什么。

缺失的控制只有在有具体边界时才是发现项：说出到达该路径的调用方、缺失的控制、拥有它的同类或路径（存在时）、以及结果。当所引用行上的控制已经给出同样保证时，不要报告缺失的第二层。

**更多检查：API 风格（More to check: API styles）** (subagent_type: `general`)
- **响应字段选择与属性级读策略**：列表、详情、搜索、错误和遗留响应上的序列化器、投影以及 include、expand 或字段选择参数。输出字段必须来自按调用方角色、操作和对象状态选择的允许清单；当返回整个模型或关联对象且其中持有受保护属性时，这就是缺陷。
  Signals: serializer, expand, projection, fields, select_related

**更多检查：认证与身份（More to check: Authentication and identity）** (subagent_type: `general`)
- **重定向与连接复用中的凭证**：出站 HTTP 客户端、代理和抓取 helper 在每次重定向、重试和协议回退处：authorization 头部、cookie、存储的主机凭证和客户端证书必须在主机、scheme 或端口变化时被丢弃，池化连接只能复用于相同的凭证和对端身份。
  Signals: redirect, follow_redirects, authorization, keepalive, proxy
- **规范标识符**：标识符比较在注册、查找和缓存键处必须使用一种规范的大小写和 Unicode 形式。
  Signals: casefold, normaliz, nfkc, unicode, lowercase

**更多检查：授权与数据隔离（More to check: Authorization and isolation of data）** (subagent_type: `general`)
- **属性级读暴露**：响应序列化器、投影、字段选择器、GraphQL selection set 和计算字段：返回的每个属性必须通过针对调用方角色的属性策略，且在字段名和别名解析之后应用。对象级检查不授权该对象的每个字段。
  Signals: serializer, resolver, projection, graphql, field
- **属性级写允许清单**：请求绑定器、patch handler、ORM 批量更新、嵌套属性和导入行：必须应用针对每个角色的、可写属性的服务端允许清单。别名、旧字段名和嵌入对象必须与规范字段到达同一属性决策。
  Signals: permit, fillable, guarded, mass_assign, nested_attributes, patch

**更多检查：业务规则与价值滥用（More to check: Business rules and abuse of value）** (subagent_type: `general`)
- **提交时服务端重算价格与报价**：订单、发票和转账的提交代码：金额、数量、税费、运费和币种必须在服务端从可信的商品标识和一份存储的报价版本重算，使用带检查的十进制算术、符号与上限、合并重复行，并在目的地、币种或豁免变化时重新计价。
  Signals: price, quote, amount, tax, currency, checkout
- **支付事件绑定与平衡的生命周期**：支付提供商回调与退款、争议和打款 handler：每个事件必须被认证、去重，并通过引用、金额和币种匹配到唯一交易；生命周期状态只能前进；累计退款和贷记绝不能超过已捕获金额。
  Signals: payment, refund, dispute, payout, chargeback
- **原子化的权益核销**：优惠券、代金券、礼品卡、奖励和积分核销代码：资格检查和消费必须是绑定到主体、交易、叠加组、过期和终身上限的一次原子写；合格交易的退款或取消必须反转该权益。
  Signals: coupon, voucher, gift, reward, redeem, promo
- **审批绑定到被执行的操作**：普通工作流中的审批、同意和多方签署记录：执行者必须基于呈现给审批者的、由请求者、主体、资源、动作、金额、范围和版本构成的不可变摘要来行动，拒绝后续编辑，拒绝请求者自任审批者，且审批只消费一次。
  Signals: approv, sign_off, consent, requester
- **出站消息限制与同意**：较低信任动作发送 email、SMS、推送、邀请或通知的 handler：入队之前必须在每条等价路由上应用以规范行为人、收件人和模板为键的累计限制，必须检查收件人同意或验证，并限制每次触发的投递数。
  Signals: sms, email, sendmail, send_mail, notification, invit
- **服务端挑战与风险决策验证**：人机挑战、bot 检查和风险决策验证：证明必须在受保护效果之前在服务端验证，绑定到预期的动作、主机名和行为人，只在新鲜时接受一次，且验证器错误或超时必须拒绝——在该效果的每条路由上。
  Signals: captcha, turnstile, siteverify, challenge, risk_score
- **批量读取的总量上限**：列表、搜索、导出和资料路由：页大小和总触及量必须在服务端设限，记录的每种表示必须返回同样的最小字段集，累计读取必须按规范行为人在等价路由间计数，而不是按路由或按请求。
  Signals: page_size, per_page, max_results, bulk, pagination
- **把守决策的域格式验证器**：把守支付、身份、授权或 sink 决策的校验和、卡号、账户、邮编、电话和证件号验证器：每个必须遵循公布的格式及其长度界限、分隔符和数字集，并且只接受有效值。缺陷只有在把守一个边界或影响一个主体时才算数。
  Signals: checksum, luhn, iban, postal, postcode, phone

**更多检查：密码学、秘密与证书（More to check: Cryptography, secrets, and certificates）** (subagent_type: `general`)
- **口令验证器存储**：口令验证器创建、登录验证和迁移代码：每处必须调用专门的口令哈希函数并带唯一随机盐，按当前的工作量和内存设置存储算法与成本参数，登录时重新哈希，且不保留任何快速摘要或遗留验证器作为后备。
  Signals: password, bcrypt, argon2, scrypt, pbkdf2, md5
- **密码学上下文绑定**：每次加密、解密、签名和验证调用：关联数据或域分离标签必须绑定密钥版本、租户、收件人集合、用途和协议，并认证信封元数据，使接收方拒绝被移动到另一上下文或密钥标识符范围的有效对象。
  Signals: aad, associated_data, encrypt, decrypt, envelope, key_id
- **一致的密码学失败与压缩**：解密和验证的失败处理，以及加密前的任何压缩：标签检查必须先于去填充、解析或解压；所有失败原因必须给出同一状态、主体和连接行为；秘密不得与较低信任的输入一起压缩。
  Signals: decrypt, padding, mac, compress, gzip
- **算法与参数允许清单**：每个算法、模式、填充、密钥长度和标签长度参数，包括提供商默认值和别名串：每个必须经由一个允许清单解析，排除废弃的摘要和密码、短密钥、遗留填充和截断标签；任何对端、头部或存储记录都不得在清单之外选择。
  Signals: algorithm, cipher, sha1, md5, ecb
- **生成值的有效熵**：令牌、验证码和密钥的生成直到最终存储或发送的字符串：值必须来自系统生成器且无调用方管理的种子，在截断和编码之后仍为其生命周期和尝试限制保留足够位数，并避免模偏差和跨 fork 复制的生成器状态。
  Signals: random, uuid, nonce, seed, entropy
- **被验证的对象即被消费的对象**：在任何签名格式上于签名验证之后运行的代码：消费者必须使用验证器返回的确切字节或类型化对象，不做第二次解析、重新序列化或对分离内容的单独抓取，且解析器必须拒绝重复键和非规范编码。
  Signals: verify, signature, jws, canonical, reserializ
- **仓库内自实现的原语**：密码、曲线、大数算术和签名数学的仓库内或 vendored 实现：必须验证点和参数，不含依赖秘密数据的分支、表索引或提前退出，并通过公布的测试向量；否则要求一个有维护、固定版本的提供商。
  Signals: curve, bigint, montgomery, scalar, ecdsa, ed25519

**更多检查：部署与暴露的服务（More to check: Deployment and exposed services）** (subagent_type: `general`)
- **退役和影子 API 路由**：查看网关和路由表中的旧版本、预览或预演主机、schema 或自省路由。每个被路由的版本必须有现任所有者，并具备与当前版本相同的认证、授权和限制；退役版本必须在网关和 origin 处取消路由。
  Signals: v1, legacy, deprecated, staging, introspection, swagger
- **发布构建中的示例与默认内容**：查看发布镜像、打包和重置或克隆路径。示例应用、演示租户、示例配置和默认主体必须不存在于发布构建中，且重置不得恢复默认凭证或在可达的监听器上重新打开 setup。
  Signals: sample, demo, default_password, seed, fixture
- **作为安全闸门的模式开关**：模式开关开启的每条路由、认证绕过、种子用户、调试工具或更弱的设置（`import.meta.env.DEV`、`NODE_ENV` 检查、`app.get('env')`、`settings.DEBUG`、`dev` profile、`cfg!(debug_assertions)`）：开关的名字不是它的条件。追踪谁设置该开关、它何时被求值、以及未设置时的取值（Express 的 `env` 和对非 `production` 的检查在 `NODE_ENV` 未设置时为真）。检查哪些已交付构建和部署会打开它，例如预演、预览、测试或自托管环境。报告较低信任调用方在那里到达特权动作、敏感数据或被削弱控制的情形；仅限开发的代码必须从交付构建和路由中剔除，或要求授权。
  Signals: dev, meta, node_env, is_dev

**更多检查：数据暴露（More to check: Exposure of data）** (subagent_type: `general`)
- **访问控制：发送数据的字段级授权**：响应序列化器、include/expand 选择器、graph resolver、备选格式与 API 版本、错误 body、email 和 webhook 载荷：每个必须从为收件人授权的显式字段允许清单构建输出，绝不从整个水合对象构建。比较同一记录的各序列化器，找出多余字段。
  Signals: serializer, to_json, response, webhook, payload
- **显眼项：source map 与诊断构建输出**：生产构建和打包器配置、静态资源发布步骤、框架诊断设置：内嵌原始源的 source map、构建 manifest、profiler 和管理端点。生产输出必须排除它们，或只在读取者授权之后提供服务，且旧的部署槽不得保持它们可达。
  Signals: sourcemap, source_map, devtool, actuator, profiler

**更多检查：文件、解析器与序列化（More to check: Files, parsers, and serialization）** (subagent_type: `general`)
- **XML 外部资源解析**：接收不可信文档的每个 XML 解析器、schema 验证器和样式表转换器：DTD 处理、外部实体、外部 schema、XInclude、样式表导入、文档函数和扩展函数必须被禁用，或经由一个拒绝的 resolver 路由。在固定版本上验证库的默认值。
  Signals: xml, dtd, entity, xinclude, xslt, lxml, saxparser
- **不可信字节的对象反序列化**：从请求、cookie、缓存、队列或文件字节构建任何类型的解码器：Java `readObject`、`XMLDecoder`、XStream 和 SnakeYAML；PHP `unserialize` 及 PHP 8.0 之前对 `phar://` 路径的文件调用；Ruby `Marshal.load` 和不安全的 `YAML.load`；Python `pickle`、`shelve`、`torch.load`、`joblib` 和不安全的 `yaml.load`；.NET `BinaryFormatter` 和 `LosFormatter`；JSON 类型标签（Jackson default typing、Json.NET `TypeNameHandling`、fastjson `autoType`）。较低信任的字节只能到达纯数据格式或封闭的类型允许清单；库的 gadget 类就够了。
  Signals: deserializ, unserialize, pickle, marshal, loads, read_object, object_input_stream, binary_formatter, type_name_handling, auto_type, phar
- **用已知密钥签名的序列化状态**：服务器签名并交给客户端的状态（ASP.NET ViewState、Rails cookie、Flask 和 Django 的签名会话）：密钥必须对部署唯一，且不存在于仓库、示例、镜像和框架默认值中，签名必须在解码之前检查；MAC 关闭的 ViewState 不需要密钥。已知密钥配一个构建类型的解码器会执行代码；配纯数据解码器则伪造会话。
  Signals: viewstate, machine_key, validation_key, decryption_key, secret_key, itsdangerous, cookies_serializer, session_serializer
- **根路径与设备路径组件**：接受调用方所供组件的每次路径拼接：在每个支持的平台上，根路径、驱动器相对、网络共享、设备、超长、备用流和伪文件名必须在拼接之前被拒绝，因为许多拼接函数在组件为根路径时会丢弃前缀。
  Signals: filepath, path_join, drive, unc, win32
- **调用方选择的文件目标**：每个指名要读、写、删除、include 或加载的文件的请求字段或存储字段，即使没有穿越：值必须是不透明标识符或允许清单中的句柄，解析为调用方有权限的对象，并在使用时由消费进程检查。
  Signals: filename, file_path, filepath, sendfile, send_file
- **唯一的文件类型判定**：判定文件类型的每处（扩展名、声明类型、前导字节、成功解析、响应头）：由解码内容得出的一个判定必须管辖接受、存储和服务。有歧义或尾部多余的内容被拒绝，响应携带固定类型、no-sniff 头和附件 disposition。
  Signals: mime, content_type, magic, extension, upload, sniff
- **服务器运行或 include 的上传**：上传 handler 及其目标目录：存储的文件和解压的压缩包必须位于 handler 映射脚本扩展名（`.php`、`.phtml`、`.phar`、`.jsp`、`.aspx`、`.cgi`）的每个根之外，且服务器不得在那里读取 `.htaccess`、`web.config` 或 `.user.ini`。检查是对最终解码名称的每个扩展名、不区分大小写的允许清单；声明的 content type 不是检查。上传可控制的路径不得到达 `include`、`require`、模板渲染或类加载器。
  Signals: upload, move_uploaded_file, htaccess, pathinfo, document_root, multipart, multer
- **导出文件中的活动内容**：把用户控制的字段写入电子表格、分隔符、日历、联系人或文档格式的每个导出器：最终序列化器必须把每个字段强制为字面文本，使公式前缀、链接或外部引用在前导空白、区域设置分隔符、转换或往返导入之后不再活跃。
  Signals: csv, xlsx, ics, vcard, spreadsheet
- **文件名生命周期**：客户端提供的文件名的一生：存储必须使用生成的标识符。显示名一次性规范化，对大小写、Unicode 形式、保留名、尾部点和截断做冲突检查，并针对每次下载头、日志、命令和 UI 用途分别编码。
  Signals: filename, original_name, originalname, content_disposition, upload
- **文件创建权限与位置**：创建、复制、恢复或备份敏感文件的每次调用：限制性的模式和所有者必须在创建时设置，而不是之后。继承的 ACL 和保留的模式被重置，备份、编辑器文件和导出绝不放在被服务或共享的根之下。
  Signals: chmod, umask, mkstemp, o_creat, backup, permission

**更多检查：固件与设备（More to check: Firmware and devices）** (subagent_type: `general`)
- **生产构建中的调试与制造能力**：生产构建中的调试端口、串口控制台和制造命令配置：每项能力必须被禁用，或对每次操作要求设备绑定的授权，且必须由一个生命周期状态把守，任何引导模式、strap 或维护命令都不能把它拨回。
  Signals: jtag, uart, swd, manufactur, fuse, debug
- **与秘密无关且容错的安全决策**：引导、认证和密码代码中的验证与秘密处理例程：分支、表索引和循环长度不得依赖秘密；通过/失败结果必须默认失败、使用非平凡的编码值，并在安全状态转换之前被检查多次。
  Signals: memcmp, constant_time, glitch, fault, boot
- **在场与联锁输入**：重置、恢复、解锁、越过联锁或启用执行器的 handler：在场和联锁输入必须来自软件和命令通道都无法写入的信号，必须对那一次动作是新鲜的，且在丢失或过期时选择拒绝或安全状态。
  Signals: interlock, presence, actuator, button, unlock

**更多检查：解释器与注入（More to check: Interpreters and injection）** (subagent_type: `general`)
- **参数向量中的选项注入**：把请求、文件或存储值放入参数数组的进程调用：值不得被读作选项、子命令或响应文件。要求 end-of-options 标记、固定的选项集和经过验证的位置参数。没有这些的参数数组不是控制。
  Signals: exec, spawn, subprocess, argv, child_process
- **传给 shell 的命令字符串**：把单个命令字符串交给 shell 或分词器的调用（`sh -c`、`cmd /c`、`shell=True`、`system`、`popen`、反引号、`child_process.exec`、带 `shell: true` 的 `spawn`、单字符串的 `Runtime.exec`、批处理文件目标）：较低信任的值只能作为独立参数或环境值进入，绝不进入字符串。平台的引用函数（`shlex.quote`、`escapeshellarg`）只对 POSIX shell 的一个完整参数是控制；自制的引用函数不是控制。
  Signals: shell, popen, passthru, shlex, subprocess, child_process, exec
- **导出中的公式单元格**：CSV 和电子表格导出的写入者：来自存储或导入数据的每个单元格必须按目标电子表格编码为字面文本，在前导空白或控制字符之后、在分隔符或区域设置转换之后同样如此。原生电子表格格式必须写字符串单元格，绝不写公式单元格。
  Signals: csv, xlsx, spreadsheet, cell, formula
- **邮件、出站头部与行协议写入者**：拼装邮件（收件人、主题、显示名、自定义头部）、出站请求头部或面向行式后端协议的命令的代码：字段必须经过结构化的地址、头部或成帧库；最终解码之后的换行和分隔符被拒绝；头部名和命令归服务器所有。
  Signals: smtp, mail, header, crlf, recipient, subject
- **查询构建器中的操作符对象与原始片段**：传给文档存储、查询构建器或搜索/图/分析客户端的过滤、排序、投影和关系输入：每个必须是预期类型的标量或封闭 schema 的成员。拒绝调用方提供的操作符键、嵌套对象、原始片段和管道阶段。
  Signals: mongo, aggregate, knex, sequelize, elasticsearch, raw_query
- **表达式引擎与生成代码**：求值或编译表达式、规则、工作流条件、语法树或写到磁盘稍后加载的源文本的调用：程序文本和树节点必须归服务器所有。较低信任的数据（包括模型或转换器的输出）只作为类型化变量进入，没有宿主对象、反射或方法访问。
  Signals: eval, expression, compile, ast, spel, ognl, mvel
- **来自输入的模板源**：从字符串编译或渲染模板的调用（`render_template_string`、Jinja `from_string`、Jinja、Mako 或 Django `Template(...)`、Go `template.New(...).Parse`、`Handlebars.compile`、`ERB.new`、Velocity `evaluate`、Freemarker、来自输入的 Spring 视图名或 Thymeleaf 片段）：模板文本必须是服务器所有的文件或常量，较低信任的文本只作为上下文变量进入。租户可编辑模板的场合，引擎沙箱必须开启并阻断到达宿主对象的 helper。
  Signals: template, render_template_string, jinja, erb, handlebars, mustache, velocity, freemarker, thymeleaf, twig
- **服务端模板中的输出上下文编码**：服务端渲染的视图：所有产出标记的模板必须开启 autoescape，每个 raw helper（`|safe`、`mark_safe`、`Markup(...)`、`html_safe`、`raw`、`{{{ }}}`、`{!! !!}`、用于 HTML 的 Go `template.HTML` 或 `text/template`、服务端渲染中的 `v-html` 或 `dangerouslySetInnerHTML`）只接收服务器所有或已清洗的标记。HTML 转义不保护 script 块、事件或未加引号的属性、URL 或 CSS 中的值：每个都需要其上下文的编码器，URL 需要阻断 `javascript:` 的 scheme 允许清单。
  Signals: autoescape, mark_safe, html_safe, safe, markup, dangerously_set_inner_html, sanitiz
- **由运行时解析的名称**：运行时解析的类、模块、include、回调、变量和命名查找字符串（反射、autoload、include 路径、目录或命名查找、变量提取、配置键）：每个名称必须经由封闭的、调用方特定的注册表映射。远程加载、协议处理器和向内部名称的回退必须关闭。
  Signals: reflect, for_name, autoload, jndi, extract, class_loader
- **目录过滤器与可分辨名称**：由用户名、组名或同步的身份字段构建的目录搜索过滤器和可分辨名称：使用库的过滤器和名称构建器。过滤器转义不得应用于名称组件，反之亦然。属性名和控件来自固定的映射。
  Signals: ldap, dn, filter, directory, active_directory
- **来自输入的格式与模式文本**：格式化字符串和正则表达式模式：格式或模式文本必须是常量或服务器所有。较低信任的文本只作为类型化参数进入，或在引擎边界处字面引用，标志和替换语法归服务器所有。检查参数索引、属性遍历和匹配语义，而不只是成本。
  Signals: regex, reg_exp, sprintf, format_string, pattern
- **日志记录结构**：日志调用和结构化日志的字段合并：较低信任的值不得创建记录边界、覆盖固定字段（如 severity 或 source）或携带终端控制字节。读取日志的告警和自动化必须基于经过认证的事件元数据行动，而不是消息文本。
  Signals: logger, logging, syslog, audit, log_entry

**更多检查：服务间的出站请求（More to check: Outbound requests between services）** (subagent_type: `general`)
- **凭证绑定到目的地**：附加 authorization 头部、cookie、客户端证书、代理凭证或请求签名的出站客户端：在每次重定向、重试和重新解析处，scheme、主机或端口变化时凭证必须被移除或重算，签名必须绑定规范 authority。
  Signals: authorization, redirect, proxy, signature, sigv4
- **渲染器与导入器的派生抓取**：解析所供内容的服务端渲染器、转换器、headless 浏览器、预览器和导入器：每个派生请求（样式表、图像、frame、字体、manifest、feed、压缩包成员）必须通过与顶层引用相同的目的地策略，经由请求拦截或渲染器的网络隔离。
  Signals: puppeteer, playwright, headless, wkhtmltopdf, render, pdf
- **存储的投递目的地**：存储的 webhook、回调和通知目的地：worker 必须在每次投递、重试和重放时对有效地址应用目的地策略，而不只是在注册时。更新、禁用、删除和租户转移必须使排队中的作业失效。通过了所有权验证的主机必须是投递主机。
  Signals: webhook, callback, delivery, retry, destination
- **地址分类，而非主机文本**：比较主机字符串或模式的目的地允许/拒绝清单：检查必须对解析后的二进制地址分类，覆盖回环、私有、链路本地、IPv4 映射和转换的 IPv6、zone 标识符以及非十进制 IPv4 形式，并拒绝 userinfo、重复编码和有歧义的分隔符。
  Signals: ipaddress, ip_address, private, loopback, cidr, ssrf
- **scheme、处理器、端口与套接字选择**：拥有多个协议后端的抓取库和传输工具：显式的 scheme 允许清单必须应用于首个请求和每次重定向，未用的处理器必须禁用，请求输入不得选择固定集合之外的端口、本地套接字路径或代理隧道目标。
  Signals: scheme, protocol, curl, socket_path, gopher, port
- **获批地址即连接地址**：为目的地处检查而解析主机名的那一行与发起连接的那一行：每个 A 和 AAAA 应答都必须获批，连接必须使用获批的地址或在连接时重复检查，包括通过代理、重试和池化连接。
  Signals: dns, lookup, getaddrinfo, connect, rebind, resolve

**更多检查：协议与消息（More to check: Protocols and messaging）** (subagent_type: `general`)
- **TLS 协商与端点身份**：每个客户端和监听器的 TLS 建立代码与配置：验证器回调、主机名检查、最低版本、cipher 列表、机会升级 handler、恢复缓存。链和名称验证必须开启，强制最低版本，升级必须强制并丢弃缓冲的明文，恢复的会话绑定到已验证的身份。
  Signals: tls, ssl, starttls, hostname, cipher, resumption
- **解析名称作为信任决策**：用于信任决策的每个已解析名称或地址：反向查找允许清单、先检查后连接的序列、池化或重连的客户端。连接必须使用被检查的确切地址，每次重连必须重新应用目的地策略，对端身份绝不得依赖名称查找。
  Signals: reverse_dns, gethostbyaddr, ptr, reconnect, lookup

**更多检查：沙箱与不可信代码（More to check: Sandboxes and untrusted code）** (subagent_type: `general`)
- **受限解释器对象图**：宿主传入受限脚本 realm 的每个对象、回调、错误值和模块加载器：都不得通向宿主构造器、原型、反射或原生绑定；模块必须从显式映射解析；解释器进程本身必须由 OS 级边界限制。
  Signals: vm, sandbox, realm, isolate, quickjs

**更多检查：智能合约与共识（More to check: Smart contracts and consensus）** (subagent_type: `general`)
- **签名摘要域绑定与签名者计数**：签名验证器重建的每个摘要：必须以无歧义的编码绑定链、验证合约、动作、签名者范围的 nonce 和过期；nonce 必须被原子消费；可延展的签名形式必须被拒绝；阈值检查必须对每个已验证的现任签名者只计一次。
  Signals: ecrecover, eip712, nonce, permit, signature, threshold
- **舍入方向与账目守恒**：份额、费用、奖励和汇率的代码：必须先乘后除、显式转换小数位、在入口和出口对调用者舍入、贷记实测的余额变化而非请求金额，并以内部跟踪的总量为份额定价，使直接捐赠无法移动它。
  Signals: shares, decimals, round, total_assets, mul_div
- **合约调用者检查与初始化器封闭**：每个改状态的合约函数、fallback、批量路径和模块 hook：授权必须检查直接调用者，绝不检查交易发起者，且先于任何变更；初始化器必须与部署原子地运行、在实现合约上禁用、并位于单调的版本守卫之后。
  Signals: only_owner, onlyowner, initializer, upgradeable, payable
- **外部调用前提交；检查调用结果**：合约代码中的每次外部调用、价值转移和令牌 hook：状态必须在调用之前提交，或一把锁覆盖共享该状态的每个入口点和定价视图；每次调用结果必须被检查，失败必须回滚依赖的记账。
  Signals: reentran, non_reentrant, safe_transfer, external_call
- **参与者可移动的价格、权力、熵与顺序**：参与者可以在一笔交易或一个区块内移动的、承载价值的决策输入：价格需要新鲜度、轮次完整性、小数位和偏差检查；投票权力需要更早的快照；熵不得来自区块字段；兑换和申领需要调用者设定的最小结果和截止时间。
  Signals: oracle, price, twap, slippage, deadline, votes
- **升级布局、委托目标与地址代码身份**：代理升级、委托执行目标和受信地址：目标必须来自固定的授权集合，绝不来自输入；新实现必须保持存储槽顺序和命名空间；对预测或已部署地址的信任必须绑定部署者、salt 和代码哈希，而不是代码大小。
  Signals: delegatecall, implementation, create2, extcodesize, storage_slot, proxy

**通配（Wildcard）** (subagent_type: `general`)
你不被给定类别。在已分配的标准类之外寻找漏洞。

阅读看起来枯燥或与安全无关的代码。跟踪不完整的、实验性的、兼容性的和回退的功能，但保持与其他类相同的具体边界和验证要求。

使用这些起点，但不要局限于它们：
- 代码库中最奇怪的代码是什么？它为什么存在？被滥用会发生什么？
- 是否有半成品、实验性或硬拼上去的功能？它们的审查最少，安全最弱。
- 用前端绝不会用的方式调用 API 会怎样？UI 约束用户，API 不约束。哪些 API 调用可能但客户端从不发起？
- 是否有隐藏或未成文的端点、参数、头部或功能？查看路由注册、中间件和配置中文档没有提到的东西。
- 把设计上不一起工作的功能混用会怎样？本地化 + 预览 + 缓存。导入 + 插件 + webhook。OAuth + 代入 + API 密钥。
- git 历史里有什么有趣的？被回退的安全修复、被注释掉的认证检查、提交后又删除的秘密（仍在历史里）。
- 哪些有效账户的动作影响其他用户、共享完整性、可用性或运营方成本？验证这些动作周围的容纳、配额、授权和恢复。
- 哪些操作不可逆或需要升级确认？把授权和批准绑定到最终的主体、动作和资源。
- 代码对环境做了哪些假设？数据库在本地、时钟准确、DNS 可信、文件系统区分大小写？
- 看测试文件——它们**没有**测试什么？把开发者想到的边界情况（有测试）与没想到的（无测试）比较。

在你被分配的范围内追踪异常，直到不变式有定论。某处看起来奇怪，就把它读到能说出它是否安全。函数若有注释解释它为何安全，验证该解释。变量若名为 `temp`、`hack` 或 `legacy`，仔细读它。

**显眼项（Obvious things）** (subagent_type: `general`)
其他 agent 猎捕微妙缺陷。这个 agent 检查那些因为人人都以为别人查过而容易遗漏的基础暴露：
- 源码中是否有硬编码的密码、API 密钥、令牌或秘密？（grep `password`、`secret`、`apikey`、`token`、`Bearer`、`-----BEGIN`、常见默认密码）
- 是否有涉及安全的 TODO/FIXME/HACK/XXX 注释？（`TODO: add auth`、`FIXME: validate input`、`HACK: skip permission check`）
- 调试/开发模式是否正确把守？能否在生产中通过环境变量、查询参数或头部开启？
- 是否有能在生产中生效的测试/示例/种子凭证？
- 是否有未受保护的 `/debug`、`/admin`、`/test`、`/status`、`/health`、`/metrics`、`/env`、`/.env`、`/config` 端点？
- 仓库里是否提交了 `.env`、`.env.local`、`credentials.json`、`*.pem`、`*.key` 文件？
- `.gitignore` 是否真的覆盖了秘密、上传和本地配置？
- 依赖是否固定版本？依赖树中是否有已知 CVE？（检查锁文件）
- 是否有带动态输入的 `eval()`、`exec()`、`child_process`、`Function()`、`vm.runInContext`、`import()`？
- CORS 头是否为 `*` 或过于宽松？`Access-Control-Allow-Credentials` 是否与通配 origin 组合？
- cookie 是否缺少 `HttpOnly`、`Secure` 或 `SameSite` 属性？
- 是否有开放重定向？（名为 `redirect`、`return`、`next`、`url`、`goto`、`continue` 的参数未经验证进入重定向）
- 是否强制 TLS？是否有仅 HTTP 的端点？
- 生产环境的错误响应是否返回堆栈、内部路径或 SQL 错误？

这个 agent 不需要创造力。它需要彻底和字面。检查每一项。报告每个结果。

**重要**：这个 agent 报告的任何发现项，都必须验证完整代码路径，而不只是表面现象。cookie 缺 `HttpOnly` 时，检查 cookie 是否含安全敏感数据、JS 是否按设计需要读取它。错误消息含字段名时，检查该字段是否真的会被敏感数据填充。标记不是发现项——报告前先追踪影响。
