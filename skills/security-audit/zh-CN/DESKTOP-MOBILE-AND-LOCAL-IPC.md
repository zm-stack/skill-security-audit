# 桌面、移动与本地 IPC 猎捕（Desktop, Mobile, and Local IPC Hunting）
Signals: intent\b, deeplink, deep_link, universal ?link, webview, wkwebview, electron, ipcMain, ipcRenderer, contextBridge, xpc\b, nsxpc, ipc\b, AndroidManifest, ContentProvider, BroadcastReceiver, url ?scheme
Path signals: (^|/)(AndroidManifest\.xml|Info\.plist)$, \.(swift|kt|m|mm)$, electron, preload, ipc

#### 何时使用本文件（When to use this file）

当目标是桌面或移动应用、特权辅助程序、更新器、本地守护进程、webview 宿主、深链 handler、浏览器原生消息宿主或本地 IPC 客户端/服务端时，使用本文件。相关的不可信角色可能是下载的文档、远程网页内容、另一个本地应用、另一个 OS 用户、沙箱中的进程或较低权限的账户。陈述该起始能力，而不是把所有本地用户视为等同。

浏览器侧 webview 行为用 `CLIENT-SIDE.md`，原生内存与加载器安全用 `MEMORY-SAFETY-AND-BINARY.md`，更新真实性用 `SUPPLY-CHAIN-AND-RELEASE.md`。

## 核心纪律（Core discipline，包含进该领域每个 agent 的提示词）

```
- Establish the realistic local or remote-content attacker: another app, another OS user, a sandboxed child, an untrusted document, or a remote origin. Self-harm within the same account and authority is not a boundary violation.
- Paths, process names, bundle/package IDs, and claimed sender fields are not peer authentication. Use OS peer credentials, code identity, capability handles, or protected channel state.
- The native bridge or helper must authorize each operation and final resource after parsing. A trusted UI or broker does not make attacker-influenceable arguments trusted.
- OS sandbox, signing, entitlements, permissions, keychain ACLs, exported-component policy, and prompt behavior are real controls when pinned and visible.
- Use `confirmed` for source evidence plus bounded local/emulator tests. Use `needs_validation` when signing, manifest merge, OS version, device policy, installer ACL, or packaging is required but not observable.
```

## 深链、回调与导航攻击类（Deep-link, callback, and navigation attack classes）(subagent_type: `general`)
Signals: deeplink, deep_link, scheme, intent, openurl, applink

**自定义 scheme 与深链歧义（Custom-scheme and deep-link ambiguity）**
另一个应用或页面可以调用一个修改状态、导入数据、完成认证或选择账户的路由，而没有当前会话和一次性回调绑定。审查 URI 规范化、重复的查询字段、scheme/主机/路径匹配、导出的 activity/handler 策略，以及过期/重放的链接。

**应用与账户交接混淆（App and account handoff confusion）**
OAuth、SSO、魔法链接、邀请、设备配对、无密码或支付回调返回到了错误的已安装应用、配置文件、租户或待处理事务。把状态绑定到发起方的应用身份、当前会话、账户、提供商、操作和有效期。

**文件打开与 intent 权限混淆（File-open and intent authority confusion）**
关联文件、分享 intent、拖放项、剪贴板记录、通知动作或打开文件事件触发了一个特权操作，却没有确认内容类型、适用时的发送者信任、当前用户意图和最终目标。

## Webview 与原生桥攻击类（Webview and native-bridge attack classes）(subagent_type: `general`)
Signals: webview, wkwebview, javascriptinterface, evaluatejavascript, bridge, loadurl

**导航来源到桥的混淆（Navigation-origin to bridge confusion）**
远程或受攻击者控制的帧能够到达一个仅为打包内容准备的 JavaScript/原生桥。在调用时和每次导航、重定向、子帧创建、弹窗以及错误/回退页之后验证来源。URL 前缀检查和初次加载检查是不够的。

**过宽的原生桥能力（Over-broad native bridge capabilities）**
网页内容可以通过通用桥选择任意文件、命令、IPC 方法、凭证或系统动作。检查方法允许清单、规范化的参数、用户/租户权限、手势/确认要求和返回值泄露。

**Webview 文件与全路径访问（Webview file and universal access）**
远程内容能够读取应用本地文件、特权自定义 scheme 或内部来源，因为文件访问、全局访问、混合内容、调试接口或自定义协议 handler 意外地合并了来源。在无可达的受保护内容时，缺失一条限制性设置属于加固问题。

## 本地 IPC 与导出组件攻击类（Local IPC and exported-component attack classes）(subagent_type: `general`)
Signals: ipc, xpc, exported, contentprovider, broadcastreceiver, binder

**IPC 对端认证缺口（IPC peer-authentication gaps）**
Unix socket、命名管道、XPC、Binder、D-Bus、原生消息、RPC、共享内存或回环监听器在未检查 OS 凭证、代码身份、沙箱 token 或通道所有权的情况下接受了较低信任的对端。要求通道背后有有意义的方法或泄露。

**声称主体与通道身份不符（Claimed principal versus channel identity）**
已认证的进程/通道属于某个应用或用户，但请求字段选择了另一个用户、租户、配置文件或能力。把每个方法和资源绑定到对端凭证，而不是调用者声明的标识符。

**导出服务、activity、receiver 或 provider 越权（Exported service, activity, receiver, or provider overreach）**
移动端组件或本地自动化端点可被外部调用，却执行原本面向应用自身的操作。审查最终合并的清单、intent 过滤器、权限/签名级别、路径授权和替代别名。打包后清单状态未知时需要 `needs_validation`。

**IPC 生命周期与关联混淆（IPC lifecycle and correlation confusion）**
可预测的请求 ID、复用的句柄、过时的通道、继承的描述符、全局可写的 socket 路径或重启行为，让一个对端可以应答、取消或复用另一个对端的操作。审查 socket 文件、锁、端口和共享映射的创建权限与清理。

## 特权辅助与本地文件攻击类（Privileged-helper and local-file attack classes）(subagent_type: `general`)
Signals: helper, setuid, sudo, chmod, chown, symlink

**特权辅助程序作为被混淆的代理人（Privileged helper as confused deputy）**
低权限调用者可以选择特权命令、文件、服务、用户或系统设置，而没有逐操作授权。审查 sudo/polkit/UAC/XPC 辅助规则，并确保辅助程序独立校验规范化后的参数。

**安装、更新与修复路径信任（Install, update, and repair path trust）**
特权安装器/辅助程序在授权之后读取较低信任角色可写的清单、脚本、包、符号链接、工作目录或修复状态。把授权绑定到不可变的内容和安全的目标路径。

**本地文件所有权与 TOCTOU（Local file ownership and TOCTOU）**
应用检查了一个文件/路径，然后在特权读/写期间跟随了替换、符号链接、挂载或大小写/规范化变化。使用相对于描述符的操作并验证最终所有权。文件打开之后的解析交给 `MEMORY-SAFETY-AND-BINARY.md`。

**凭证存储与本地秘密边界不匹配（Credential-store and local-secret boundary mismatch）**
钥匙串/密钥库条目、token 文件、备份、日志、剪贴板、通知预览或本地配置可以被权限更低的另一个应用/配置文件/用户读取。仅同一预期 OS 账户可读的明文不自动构成漏洞；说出较低信任的读取者和凭证的权限。

## 应用状态与设备生命周期攻击类（Application-state and device-lifecycle attack classes）(subagent_type: `general`)
Signals: logout, switch, notification, clipboard, keychain

**账户切换、注销与设备恢复泄露（Account switch, logout, and device restore leakage）**
缓存数据、后台任务、小组件、通知、本地数据库、webview 存储或生物特征批准在注销/账户切换之后仍然存在，并出现在后来的账户下。审查备份/恢复和多配置文件行为。

**待处理动作与用户在场混淆（Pending-action and user-presence confusion）**
通知、小组件、快捷方式、分享面板、生物特征提示或延迟操作授权了与显示不同的动作、在过期后执行、或使用另一个配置文件的待处理状态。把确认绑定到规范化的动作、资源、账户和当前前台状态。

## 更多攻击类（More attack classes）(subagent_type: `general`)

**渲染器隔离与 preload 暴露（Renderer isolation and preload exposure）**
Signals: preload, context_isolation, node_integration, browser_window, web_preferences, sandbox
审视可加载远程内容的每个窗口的 webview/渲染器创建选项和 preload 脚本。上下文隔离和沙箱必须开启，运行时集成必须关闭。preload 必须暴露窄化的、检查参数的函数，而不是裸的 IPC 句柄或运行时模块。

**通知、剪贴板与截屏表面（Notification, clipboard, and screen-capture surfaces）**
Signals: notification, clipboard, screenshot, flag_secure, widget
展示受保护内容的屏幕、通知、小组件、分享预览和复制动作：推送载荷、锁屏可见性、任务切换器快照、截屏和剪贴板写入。要求最小载荷、私有可见性、敏感视图的截屏保护、带过期的剪贴板敏感标记，以及在注销和账户切换时清除。

**链接关联绑定（Link association binding）**
Signals: assetlinks, applinks, associated, autoverify, intent
审视发布清单的域关联文件和链接过滤器。每个关联必须点名确切的包名和当前的签名证书；过滤器必须使用经核验的 HTTPS 主机和窄路径；调试和内部 handler 不得在发布构建中导出。

**桌面协议处理器注册与参数传递（Desktop protocol-handler registration and argument passing）**
Signals: set_as_default_protocol_client, protocol_handler, url_scheme, desktop_entry, second_instance
scheme 注册命令模板、启动器条目和启动参数解析：URL 必须在结束选项标记之后作为单个带引号的参数到达，绝不经过 shell 或作为开关传入。第二实例转发必须认证其发送者，主实例必须对最终路由授权。注册本身必须写保护。

**Universal link 与 app-link 所有权范围（Universal and app-link ownership scope）**
Signals: applinks, assetlinks, associated, autoverify, intent
域关联文件、关联域权限和经核验链接的 intent 过滤器：每一个都必须点名确切的主机、最窄的路径，并且只用当前的应用身份和签名指纹。通配符主机或路径、多个应用声称同一条回调路径、以及未经核验的回退过滤器，都不得接收回调 token 或待处理状态。

**本地网络发现被当作权限（Local-network discovery as authority）**
Signals: mdns, bonjour, nsd, ssdp, discovery
服务通告、浏览和解析代码，以及监听器绑定地址：通告的记录不得携带标识符或秘密，解析出的端点必须要求相互认证和独立于发现数据的逐方法授权。面向本机的监听器必须绑定回环并检查 Host 头。

**在场结果绑定到关键操作（Presence result bound to a key operation）**
Signals: biometric, lacontext, face_id, touch_id, crypto_object
生物特征与用户在场回调：成功必须释放一个绑定到确切动作的关键操作或已签名挑战，而不是代码直接信任的布尔值。录入变化时密钥必须失效，设备凭证回退必须是策略选择，提交之前必须重新检查账户、资源和动作。

**可变的委托 intent 与 intent 转发（Mutable delegated intents and intent forwarding）**
Signals: pending_intent, flag_mutable, intent, get_parcelable_extra, start_activity
创建 pending intent 和其他委托动作 token，以及重新启动来自调用者 intent 的导出组件：token 必须不可变并点名显式的目标组件；组件不得以自身身份转发调用者提供的 intent。在每个组件上显式声明 export 属性。

**传入路径、URI 与授权解析（Incoming path, URI, and grant resolution）**
Signals: content_resolver, open_file_descriptor, uri, persistable, grant
处理传入文件路径、content URI 和持久授权的 handler：必须以单个描述符一次性打开条目，且处于发送者的授权之下；拒绝应用私有存储内部的目标和链接/快捷方式文件；从该描述符校验内容；用毕即丢弃授权。

**凭证条目属性与较弱的回退副本（Credential item attributes and weaker fallback copies）**
Signals: keychain, k_sec_attr, keystore, shared_preferences, accessible
凭证存储的条目属性和存储回退：每个条目必须设置最窄的访问组、锁定状态类别、凭证绑定设备时的仅本机且不同步属性、以及账户范围的密钥。安全存储写入失败时，不得回退到明文文件或偏好副本。

**备份纳入规则与恢复重绑（Backup inclusion rules and restore rebinding）**
Signals: allow_backup, backup, full_backup_content, data_extraction_rules, restore
清单和提取规则文件中的备份与设备迁移规则，以及恢复或首次启动 handler：token、密钥和受信设备状态必须被排除或绑定设备，恢复的状态在任何消费者使用之前，必须重新认证并重绑到当前的账户、设备和安装。

**每个网络栈上的固定策略（Pinning policy on every network stack）**
Signals: pinning, certificate_pinner, network_security_config, trust_manager, urlsession
网络信任配置、信任评估回调和应用内的每个 HTTP 栈（webview、后台会话、捆绑的 SDK）：在要求固定的场合，一个发布策略必须覆盖每个栈和重定向主机、排除用户安装的和调试的信任锚、携带备用固定、并在错误时失败关闭。

**剪贴板、截屏与通知表面（Clipboard, capture, and notification surfaces）**
Signals: clipboard, flag_secure, snapshot, notification, sensitive
剪贴板写入、窗口截屏标志、后台快照 handler 和通知构建器：复制的秘密必须标记为敏感、仅本地且会过期；敏感屏幕必须阻止截屏并对应用切换器快照脱敏；通知必须在锁屏和配对设备上隐藏私密内容。

**签名展示绑定到确切字节（Signing display bound to exact bytes）**
Signals: transaction, signer, wallet, decode, display
签名软件中的交易解码、模拟和确认屏幕：展示必须从将被签名的确切字节推导，并显示链、目标、花费方、金额和每个嵌套或批量的调用；无法解码的数据必须被标记或拒绝；模拟必须绑定到当前状态。

## 通用手法（Universal moves，适用于以上全部）

- 枚举每个进程、应用组件、本地端点、URI scheme、文件关联、webview 来源和辅助程序。记录 OS 身份、运行时权限、调用者和可调用的操作。
- 阅读最终的打包输入：合并后的清单、权限、安装器规则、原生消息注册、协议处理器和 ACL 创建。源码中的声明可能在下游被覆盖。
- 在隔离的机器/模拟器上用虚构配置文件和非敏感的本地夹具验证。不要与其他用户的应用、凭证或生产服务交互。

## 验证规则（Validation rules，在此报告任何发现项之前适用）

1. 说出攻击者的起始能力、跨越的 OS/应用主体、入口通道、被接受的参数或状态、以及未授权的操作或泄露。
2. 确认适用的 OS 沙箱、对端凭证、签名、权限、entitlement、用户同意和安装器控制。未知的打包/运行时事实需要 `needs_validation`。
3. webview 桥要同时引用导航/来源控制和特权原生汇点。IPC 要引用对端认证和逐资源授权。辅助程序要验证最终规范化的目的地。
4. 本地测试保持有界并使用虚构内容/账户。证明边界结果后即停止；不把证明延伸到持久化或更广的系统修改。
5. 只有源码与本地证据链完整才返回 `confirmed`。带着确切需要的 OS、清单、签名、ACL 或设备生命周期事实返回 `needs_validation`。
