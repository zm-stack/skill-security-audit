# 云与部署猎捕（Cloud and Deployment Hunting）
Signals: iam\b, assume_?role, serviceaccount, service_account, kubectl, helm\b, terraform, 169\.254\.169\.254, metadata\.google, wrangler, cloudflared, idfromname, waituntil, presign, signed_?url, bucket\b, ingress, securitycontext, privileged:
Path signals: (^|/)(Dockerfile|Containerfile|docker-compose[^/]*|kustomization\.ya?ml|serverless\.ya?ml|wrangler\.(toml|jsonc?)|_headers|_redirects|_routes\.json)$, (^|/)(k8s|kubernetes|helm|charts?|terraform|deploy|infra)/, \.tf$

#### 何时使用本文件（When to use this file）

当仓库定义云身份、基础设施、容器、Kubernetes、服务网格、serverless 函数、边缘 worker、ingress、对象存储、托管服务或按环境的配置时，使用本文件。该领域追问的是：已部署的组件是否获得了预期的身份、隔离、网络可达性、秘密（secrets）和策略。源码表达的常常是意图而非在线事实，因此要把源码可确认的缺陷与需要部署侧验证的问题区分开。

构建与晋升（promotion）信任参见 `SUPPLY-CHAIN-AND-RELEASE.md`，HTTP 代理语义参见 `WEB-PROTOCOL-AND-AUTH.md`，数据存储的租户范围参见 `DATA-ISOLATION-AND-LIFECYCLE.md`。

## 核心纪律（Core discipline，包含进该领域每个 agent 的提示词）

```
- Do not infer a live exposure from a manifest alone. Establish which environment consumes it, what defaults or overlays modify it, and whether the source path is active.
- Map each workload's identity to specific operations and resources. Broad policy is a finding only when lower-trust input can reach an unauthorized action.
- Ingress, proxies, service mesh, metadata services, and admission policy are real boundaries, but only count a control when its configuration and attachment are visible.
- Secret references are not secret disclosure. Require a lower-trust reader, output, artifact, log path, or unsafe fallback.
- Use `confirmed` for active in-repo configurations and local rendering/policy validation. Use `needs_validation` for account policy, network attachment, runtime admission, hosted metadata, or drift that needs owner observation.
```

## 工作负载身份与 IAM 攻击类（Workload identity and IAM attack classes）(subagent_type: `general`)
Signals: iam, assume_role, serviceaccount, service_account, workload, arn

**工作负载身份越权（Workload identity overreach）**
工作负载、pod、函数、边缘 worker 或节点身份能够对超出其角色的租户、账户、资源或 API 施加动作，而不可信的请求或作业输入可以选择该目标。审查云策略条件、资源模式（resource pattern）、service account 挂载、命名空间映射和后备凭证（fallback credential）。

**跨账户或跨租户角色混淆（Cross-account or cross-tenant role confusion）**
角色扮演（role assumption）、external ID、令牌交换、工作负载联合（workload federation）或资源策略接受了未绑定到预期源账户、audience、仓库、命名空间或工作负载的身份声明。信任策略与调用方可控的声明两端都要确认。

**应用鉴权被委托给云元数据（Application authorization delegated to cloud metadata）**
应用信任调用方提供的身份头、标签、label、账户 ID 或资源元数据，而不验证它们来自云控制面或可信代理。云 IAM 和应用鉴权是两套独立的检查。

## Ingress、网络与控制面攻击类（Ingress, network, and control-plane attack classes）(subagent_type: `general`)
Signals: ingress, networkpolicy, egress, proxy, mesh, istio, envoy, loadbalancer

**意外的服务或管理面可达性（Unexpected service or management-plane reachability）**
某个 ingress、service、listener、安全组、负载均衡注解、端口映射或服务监听地址把管理、调试、指标、节点、控制面或内部 API 暴露给了更低信任的网络。仅缺失网络控制本身是 `needs_validation`；仓库控制的、通往敏感 handler 的公开路由可以是 `confirmed`。

**可信代理与网格身份绕过（Trusted-proxy and mesh identity bypass）**
后端接受来自预期 ingress/sidecar 之外的转发身份、mTLS subject 或鉴权元数据，或者某个备用端口和健康检查/遗留路径绕过网格。验证代理缺席时的头部剥离、对等可达性和 fail-open 行为。

**元数据与内部服务可达性（Metadata and internal-service reachability）**
不可信的 URL、目的地或协议选择触达实例/容器元数据、控制面 socket 或持有工作负载凭证的内部 API。URL 解析与重定向处理按 `ATTACK-CLASSES.md` 追踪；本文件确认的是已部署的网络、metadata 版本和身份边界。

## 容器与编排攻击类（Container and orchestration attack classes）(subagent_type: `general`)
Signals: container, docker, pod, securitycontext, privileged, hostpath, capabilit, kubelet, admission

**宿主机或控制面权能暴露（Host or control-plane capability exposure）**
更低信任的工作负载能够选择特权模式、capability、宿主命名空间、宿主路径、设备挂载、容器运行时 socket 或跨入节点/控制面权限的 service account 令牌。仅仅缺失 seccomp 或只读文件系统属于加固，除非某个可达的操作真的越过该边界。

**准入与策略路径不一致（Admission and policy path inconsistency）**
一条部署路线强制镜像身份、命名空间、资源、秘密或特权策略，而另一条 controller、作业、升级、恢复或兼容路径不强制。确认替代路线及其产生的已部署对象。

**命名空间与 label 信任混淆（Namespace and label trust confusion）**
网络、准入、秘密或工作负载身份策略依赖更低信任主体可以设置的 label、annotation、名称或命名空间。比较"谁控制选择器"与"匹配授予了什么权限"。

## 配置与秘密生命周期攻击类（Configuration and secret lifecycle attack classes）(subagent_type: `general`)
Signals: secret, vault, kms, rotat, credential

**安全控制优先级漂移（Security-control precedence drift）**
开发值、chart 默认值、环境变量、命令行标志、feature gate、sidecar 注入或按区域的 overlay 在某个已部署环境中关闭了认证、传输安全、租户范围或审计策略。对每个维护中的部署渲染最终配置，而不是只看基础文件。

**秘密跨工作负载边界暴露（Secret exposure across workload boundaries）**
秘密进入日志、崩溃报告、进程参数、共享环境、宽泛卷、构建输出、服务发现或另一个工作负载/租户可读的读取 API。检查秘密类型与权限；公开端点或 key ID 不是凭证。

**凭证续期与故障后备（Credential renewal and outage fallback）**
挂载、刷新、轮换或吊销工作负载凭证失败，导致过期凭证保持有效，或应用退回接受更低信任的身份模式。审查启动、就绪、重连和缓存客户端行为。

## 托管存储、事件与边缘攻击类（Managed storage, events, and edge attack classes）(subagent_type: `general`)
Signals: bucket, s3, r2, presign, signed_url, blob, storage, wrangler, tenant, transform

**对象与签名 URL 策略混淆（Object and signed-URL policy confusion）**
桶/容器策略、对象键、CDN 源站或签名 URL 未能绑定主体、操作、对象命名空间、audience 或有效期。列表/版本操作和写路径与读路径一样要审查。

**事件源身份混淆（Event-source identity confusion）**
函数或 worker 把事件体字段当作源身份，而不验证提供商签名的信封、subscription/topic、账户、区域和重放状态。比较 push、pull、retry 和死信路径。

**边缘/运行时边界错配（Edge/runtime boundary mismatch）**
边缘或 serverless 运行时假定了与源站运行时不同的秘密、API、文件系统、隔离或租户策略，而回退到源站会改变权限或缓存行为。确认哪份配置选择每条路径。对每个允许租户改变共享行为的特性（规则、transform、脚本、缓存或路由选项、源站选择、出站请求），其影响是否停留在该租户的范围之内？租户代码发出的请求必须对照发起请求的租户校验，而不是对照目标的所有者，且每个策略阶段都必须作用于它。哪些代理特性会解析并执行响应内容（include、重写、脚本注入、transform）？源站或用户内容能否注入一条由代理执行的指令？

## Serverless、边缘与有状态对象攻击类（Serverless, edge, and stateful-object attack classes）(subagent_type: `general`)
Signals: worker, isolate, binding, stub, entrypoint, preview, durable, exclude, actor, alarm, websocket, rpc, props

**复用 isolate 或热实例中的共享状态（Shared state in a reused isolate or warm instance）**
一个 isolate 或热实例服务大量请求和用户。持有请求、用户或租户数据的模块级变量、memoized 客户端或内存缓存会泄漏给下一个请求。检查请求代码会写入的每个顶层可变值。

**边缘设置的请求元数据在其他入口路径上失效（Edge-set request metadata on another entry path）**
边缘只对经过它进入的流量设置客户端地址、国家和身份头。默认平台主机名、预览 URL、内部 binding、有状态对象 stub 或子请求会带着调用方自己设置的头到达同一段代码。检查代码在每条入口路径上各信任什么。

**函数层被路由或静态资源规则跳过（Function layer skipped by routing or asset rules）**
路由清单、排除列表、assets 优先设置或 fail-open 模式让部分路径不经承担认证的函数或中间件就被服务。把这些路径与认证必须覆盖的路径做对比。

**Serverless binding 权限（Serverless binding authority）**
查看每个环境的函数与 worker 配置，以及从请求输入选择 binding 或有状态对象名的代码。每个函数只能持有它使用的 binding，预览环境不得绑定生产资源，binding 或对象名必须来自服务端的租户映射。

**Service binding 被调用方信任（Service-binding callee trust）**
查看其他函数通过 service binding 触达的 handler。被调用方必须在每次调用时对最终主体和租户做授权，不得把"经 binding 到达"当作权限。binding 缺失时必须 fail closed，不得回退到环境凭证。

**按名寻址的对象（Objects addressed by name）**
当请求点名一个长生命周期对象（actor、room、session、document、workspace）时，名称在使用前是否通过授权绑定到调用方？已连接的客户端能否写入会在随后选择资源或设置权限的状态？

## 名称与路由所有权攻击类（Name and route ownership attack classes）(subagent_type: `general`)
Signals: hostname, domain, subdomain, dns, cname, prefix, register, custom_domain, advertis

**注册、通告与映射来源（Registration, advertisement, and mapping origin）**
接受服务注册、路由或地址通告、租约选项和端口映射请求的 handler：发送方必须经过认证，且只能使用它拥有的名称、前缀和端口；冲突或过期记录需要明确的胜者和有效期；消费方必须认证它所触达的端点。当一个操作把名称挂到资源上（主机名、子域、路由、路径前缀、地址段、包名或桶名）时，它是否检查调用方对父命名空间及任何现有主张的权限？当资源被别人删除、禁用或重建时，该名称的流量和授权会怎样？

**悬空 DNS 引用与 zone 配置（Dangling DNS reference and zone configuration）**
查看仓库中声明的每条 DNS 记录、委派和 nameserver 设置。别名与委派目标必须是所有者仍然声明的资源，拆除时必须先删记录再删资源。Zone transfer 必须限制到具名的 secondary。提供商可抢占性未知时用 `needs_validation`。

## 更多攻击类（More attack classes）(subagent_type: `general`)

**编排器 RBAC 规则与绑定范围（Orchestrator RBAC rule and binding scope）**
Signals: rbac, cluster_role, role_binding, verbs, impersonate
查看每个 role、cluster role 和 binding。规则必须具名资源和命名空间、不带通配符；bind、escalate、impersonate、token-create、secret-read、workload-create 这些动词不得到达更低信任的主体；binding 不得指向其他命名空间的主体或宽泛的组。

**准入注册范围与失败策略（Admission registration scope and failure policy）**
Signals: admission, validating_webhook, mutating_webhook, failure_policy, kyverno, gatekeeper
查看每个准入 webhook 或策略注册：操作、资源、子资源、API 版本、命名空间选择器、失败策略。策略必须覆盖 create 和 update、临时容器与调试容器、每个被服务的版本、controller 创建的子对象，并且在 webhook 不可达时拒绝。

**控制面跳数间的租户上下文（Tenant context across control-plane hops）**
Signals: tenant, operator, controller, reconcil, queue
查看控制面操作的每一跳：API、队列、operator 或 controller、提供商调用。租户或账户必须来自已认证的上下文、原样传递、并对照最终资源校验。共享的 operator 不得用自己的身份解析租户作者写下的跨租户引用。

**Service account 选择与令牌 audience（Service-account selection and token audience）**
Signals: service_account, serviceaccount, audience, token_request, token_review, projected
查看工作负载 spec、作业模板或 controller 选择 service account 的每一处，以及每次令牌请求和令牌审查。更低信任的作者不得选择更高权限的 service account。令牌必须短期且绑定 audience，接收方必须校验 audience。

**注入器解析秘密引用（Secret reference resolution by an injector）**
Signals: vault, injector, annotation, secret_ref, external_secret, secret_store
查看从模板、annotation 或请求解析秘密名称、路径或版本的注入器、operator 和 binding API。解析器必须检查发起请求的工作负载或租户有权读取该确切秘密，且不得用自己更宽的身份去取。

**密钥服务边界与密钥版本（Key service boundary and key versions）**
Signals: kms, key_version, keyring, encryption_context, hsm
密钥服务策略、密钥版本字段和密钥缓存：策略必须具名主体和操作、禁止导出、要求 encryption context；新加密只能用活跃版本；轮换与吊销必须使缓存失效；已部署配置不得有本地密钥或模拟器后备。

**源站绕过边缘可达（Origin reachable around the edge）**
Signals: origin, cdn, firewall, security_group, edge
查看 CDN、过滤器或网关后面的每个源站监听器。网络规则、回源认证或私有网络必须只放行边缘，否则源站必须重复边缘的认证、过滤、限速和日志。默认虚拟主机必须拒绝未知名称。

**以代码声明的可见性与共享设置（Visibility and sharing settings as code）**
Signals: visibility, acl, public_read, share_link, listing
查看以代码为注册表、仓库、CI 工件与日志、组织和租户声明的可见性与共享设置。默认必须私有；公开链接、访客授权和应用授权必须显式且会过期。Web 根目录不得服务备份、dump、版本控制目录或目录列表。

**监听器传输配置（Listener transport profile）**
Signals: listener, tls, ssl_policy, min_protocol, hsts
查看每个监听器和 ingress 的 TLS 配置块，包括备用端口和两个地址族。每个都必须设置最低协议版本与密码套件策略、重定向明文、在合适处发送严格传输头，并且只要兄弟监听器要求客户端证书，它也必须要求。

**声明状态未被强制（Declared state not enforced）**
Signals: ignore_changes, lifecycle, prune, drift, reconcil
查看基础设施代码中忽略安全属性带外变更的指令、被关闭的调谐（reconciliation）或修剪，以及被引用但不被管理的资源。安全属性必须保持被调谐，每个例外必须具名所有者和有效期。

**边缘阶段顺序与源站缓存指令覆盖（Edge stage order and origin cache-directive override）**
Signals: edge, waf, cache_control, no_store, cache_rule
边缘阶段顺序（缓存查找、WAF、认证、边缘函数）和覆盖源站缓存指令的边缘规则，覆盖每个区域和故障切换源站。缓存响应只能在访问检查之后才能被服务；源站的 `private` 或 `no-store` 必须在边缘规则下存活；源站必须认证边缘。

**远程 shell 的主机与 principal 范围（Remote-shell host and principal scope）**
Signals: ssh, known_hosts, authorized_keys, hostkey, principal
远程 shell 客户端调用、守护进程配置、authorized-key 文件和证书 principal 映射：主机密钥必须对照固定（pin）的已知密钥校验，绝不自动接受；每个密钥或 principal 必须映射到具名账户，并带来源、forced-command、子系统和转发限制，且经跳板机时同样成立。

**隧道对端选择器与推送路由（Tunnel peer selectors and pushed routes）**
Signals: tunnel, wireguard, ipsec, allowed_ips, peer
隧道对端配置，以及安装选择器、允许地址段、路由和推送解析器设置的网关或客户端代码：每个对端的地址段必须互不相交且绑定到其已认证的密钥，推送路由必须经本地策略过滤，重新协商或故障切换必须重装同样的策略。

**沙箱启动器 fail-closed 挂载（Sandbox launcher fail-closed attachment）**
Signals: seccomp, cgroup, apparmor, selinux, unshare, launcher
启动不可信代码的启动器代码，覆盖每次启动、重启、恢复和兼容路径：命名空间、cgroup、syscall 过滤和强制访问控制的设置必须各自成功并在 exec 前验证。任何设置错误必须中止启动；任何路径都不得在未受约束的状态下继续，或在 exec 之后才挂载策略。

**生效的沙箱 capability 集（Effective sandbox capability set）**
Signals: capabilit, sandbox, manifest, grant, runner
从 manifest、标志、overlay、兼容模式和后备 runner 计算一次运行生效 capability 的代码：结果必须默认拒绝、绝不宽于声明的授予、在启动时固定到该运行身份，并且当授予被降级时在运行中的 worker 里同步缩减。

**沙箱网络出站（Sandbox network egress）**
Signals: egress, netns, sandbox, proxy, firewall
沙箱化运行的网络设置及每个宿主侧抓取或 socket 导入：运行必须有独立的网络命名空间、清空的代理环境变量，以及对两个 IP 族的每个解析地址施加默认拒绝出站，并在每次重定向后再次检查。

**每个运行时的出站强制（Egress enforcement on every runtime）**
Signals: egress, no_proxy, http_proxy, outbound, allowlist
每个发起出站请求的运行时的代理设置、代理例外列表和出站规则：例外匹配必须使用规范主机名并覆盖 IPv6 和端口，代理失败不得回退为直连，队列、serverless 和区域 worker 必须携带同样的默认拒绝出站策略。

## 通用手法（Universal moves，适用于以上各类）

- 渲染每个维护中的环境，制作外部端口、工作负载身份、网络对等、挂载秘密和云资源的矩阵。差异需要所有者或策略解释。
- 跟随更低信任的请求、对象、label 或事件进入云策略。指出哪个工作负载凭证执行最终操作，以及哪个条件应当限定它。
- 对比正常部署、迁移、恢复、节点维护、故障切换和本地/模拟器路径。审查 mesh、准入、身份、秘密或策略服务不可用时的行为。

## 验证规则（Validation rules，报告本领域任何发现项之前必须执行）

1. 确认生效的源码路径和有效的部署对象；否则用 `needs_validation` 并说明缺少哪份渲染后的 manifest 或所有者可观察的挂载。
2. 具名更低信任的调用方/工作负载、云或应用身份、可控选择器、受影响资源和未授权操作或泄露。
3. 在锁定版本上验证提供商和编排器默认值。不要假设公网 IP、可达的 metadata 服务、宽松防火墙或缺失的准入挂载。
4. 本地验证可以渲染模板、评估策略、在隔离夹具中检查容器/用户命名空间，或用虚构身份运行模拟器。不要探测在线端点或更改共享云资源。
5. 只有具备完整的活跃源码轨迹和具体边界结果才返回 `confirmed`。返回 `needs_validation` 时给出需要观察的确切部署策略、身份挂载、overlay、网络或漂移事实。
