# 客户端与浏览器猎捕（Client-Side and Browser Hunting）
Signals: document\., window\., *innerHTML, *outerHTML, *dangerouslySetInnerHTML, *postMessage, *localStorage, *sessionStorage, location\.(href|hash|search), *serviceWorker, v-html\b, \{@html\b
Path signals: \.(jsx|tsx|vue|svelte|html?)$

#### 何时使用本文件（When to use this file）

当有意义的信任决策或不受信任的渲染发生在浏览器中时使用本文件：单页应用、浏览器扩展、内嵌 webview、service worker、离线应用，以及把攻击者可影响的内容渲染进 DOM、接收跨窗口消息、或使用浏览器存储的代码。这些路径包括服务器永远看不到的来源，例如 URL fragment、`window.name`、`postMessage`、以及先前缓存的内容。

与 `ATTACK-CLASSES.md` 配合使用。本文件覆盖浏览器来源与汇（sink）、origin 边界、浏览器持久化、以及跨站状态预言机（oracle）。webview 桥的原生侧使用 `DESKTOP-MOBILE-AND-LOCAL-IPC.md`；服务器端的 CSRF、会话和认证回调使用 `WEB-PROTOCOL-AND-AUTH.md`。

## 核心纪律（Core discipline，包含进该领域每个 agent 提示词）

```
- A client-side candidate needs a controllable source and an executing or disclosing sink. Name both and show attacker-influenced data reaching the sink.
- The impact must reach a victim's session, another origin, or shared persistence. Self-injection and disclosure of the attacker's own data are not findings.
- Framework escaping, browser same-origin policy, CSP, COOP/CORP, service-worker scope, and modern noopener defaults are real controls. Verify them before assigning impact.
- Browser storage and caches are shared by origin and may outlive login state. Identify who writes, who reads, and which account, tenant, or worker lifecycle clears each record.
- Use `confirmed` only for complete source evidence plus bounded local browser tests. Use `needs_validation` when renderer, extension permission, deployed header, or browser-policy behavior is required but unavailable.
```

## DOM 与对象状态攻击类（DOM and object-state attack classes） (subagent_type: `general`)
Signals: innerhtml, outerhtml, dangerouslysetinnerhtml, insertadjacenthtml, document, eval, prototype

**基于 DOM 的 XSS（DOM-based XSS）**
把 `location` 字段、`document.referrer`、`window.name`、消息数据、存储和浏览器控制的文档状态，追踪进 `innerHTML`、`outerHTML`、`document.write`、字符串求值 API、可执行 URL、jQuery HTML API、或框架的逃生舱（escape hatch）。被框架转义的插值不是发现项。

**DOM clobbering（DOM 属性遮蔽）**
攻击者注入的 `id` 或 `name` 属性遮蔽了后续代码信任的全局变量、表单属性、配置对象或初始化标志。要求同时存在保留该属性的标记路径，和对被遮蔽值的安全相关使用。

**原型污染与 gadget 链（Prototype pollution and gadget chain）**
攻击者控制的键到达某个递归写入（如深合并或路径赋值）并修改原型状态。然后一个可达的 gadget 消费被污染的属性来改变鉴权、执行、导航或渲染。仅有 `JSON.parse`、浅拷贝、或没有 gadget 的污染是不够的。

## 跨源消息与网络攻击类（Cross-origin messaging and network attack classes） (subagent_type: `general`)
Signals: postmessage, origin, websocket, cors, credentials, addeventlistener

**`postMessage` 的 origin 与 source 信任（`postMessage` origin and source trust）**
handler 用 `event.data` 执行敏感动作，却没有精确的 origin 允许清单，且在多个 frame 共享一个 origin 时，没有检查预期的 `event.source`。发送侧，发往 `*` 的敏感数据会到达非预期的嵌入者。弱的子串、前缀、后缀或无锚定正则的 origin 匹配不是 origin 检查。

**跨站 WebSocket 请求的使用（Cross-site WebSocket request use）**
WebSocket 升级在没有 `Origin` 检查或通道特定 token 的情况下，接受来自不受信任 origin 的环境 cookie，使受害者的会话能够读取或修改数据。同时确认升级行为和安全相关的消息 handler。

**带凭证的 CORS 信任（Credentialed CORS trust）**
服务器反射或弱匹配 `Origin` 的同时允许凭证并返回敏感响应。带凭证的裸通配符会被浏览器拒绝；只报告实际被反射/允许的 origin 路径，以及跨源的数据读取或修改。

## Service worker 与浏览器存储攻击类（Service-worker and browser-storage attack classes） (subagent_type: `general`)
Signals: serviceworker, localstorage, sessionstorage, indexeddb, broadcastchannel

**Service worker 注册与 scope 接管（Service-worker registration and scope takeover）**
攻击者可影响的内容能成为被注册的 worker 脚本、控制一条接收到过宽 `Service-Worker-Allowed` scope 的路径、或在无完整性控制的情况下更改更新导入。验证最终脚本 URL、响应 MIME 类型、origin、scope、以及每个导入脚本的控制者。具有预期 scope 的普通同源 worker 不是缺陷。

**Service worker 缓存与身份混淆（Service-worker cache and identity confusion）**
worker 缓存了个性化响应，其策略却不包含账户、租户、鉴权状态或请求模式，然后在切换账户或登出后照常提供。审查 fetch 事件路由、缓存名与键、导航 fallback、缓存清理、以及错误/离线路径是否会返回另一个用户先前的响应。

**浏览器存储泄露与过期授权（Browser-storage disclosure and stale authorization）**
令牌、私有响应、草稿数据或鉴权决策留在 `localStorage`、`sessionStorage`、IndexedDB、Cache Storage、扩展存储或客户端状态中，变得可被另一个账户或较低信任的同源组件读取。仅存储令牌不是发现项；要求存在权限较小的现实读取者，或撤销/登出后的继续使用。

**跨上下文存储与广播混淆（Cross-context storage and broadcast confusion）**
`storage` 事件、`BroadcastChannel`、shared worker 或 origin 范围的缓存在标签页之间传递身份或命令，而不绑定到当前会话。检查账户切换、隐私/普通窗口、租户变化、以及可能覆盖较新认证状态的过期标签页。

## 跨站信息泄露类（Cross-site information leak classes） (subagent_type: `general`)
Signals: opener, iframe, referrer

**XS-Leaks 与跨源状态预言机（XS-Leaks and cross-origin state oracles）**
攻击者页面能在浏览器附加受害者凭证时，通过资源加载/错误事件、frame 或窗口状态、重定向行为、时序、缓存状态或响应大小，区分受保护的跨源状态。要求一个具体的含秘密谓词，例如某个私有对象、角色或账户是否存在。泛型的时序差异或公共资源可用性不是发现项。

**窗口与 opener 状态泄露（Window and opener state disclosure）**
跨源窗口被允许暴露的元数据或导航结果泄露了受保护状态，或被保留的 opener/命名窗口关系让攻击者控制的页面影响一次特权导航。检查 COOP、frame 保护、`noopener`、精确的 origin、以及可观察的状态是否机密。

## UI 重排与导航攻击类（UI-redress and navigation attack classes） (subagent_type: `general`)
Signals: frame_ancestors, x_frame_options, iframe, location, navigate

**Clickjacking**
被嵌入 frame 的改变状态动作缺少有效的 `frame-ancestors`、`X-Frame-Options` 或等价的 UI 隔离。要求存在敏感动作，并确认它在被嵌入状态下能够完成；只读内容缺失头部属于加固说明。

**客户端导航混淆（Client-side navigation confusion）**
客户端来源控制重定向或导航而没有 scheme 和目标策略，包括可执行的 `javascript:` 或 `data:` 目标。反向 tabnabbing 只适用于代码显式保留 `window.opener`、使用无隔离的 `window.open`、或支持没有隐式 `noopener` 的浏览器的情况。

## 更多攻击类（More attack classes） (subagent_type: `general`)

**扩展消息与权限权威（Extension message and permission authority）**
Signals: chrome, on_message, host_permissions, externally_connectable, extension
查看扩展清单（host 权限、externally connectable origin、web 可访问资源）和每个后台或 content-script 的消息 handler。host 匹配必须精确。每个 handler 必须检查发送者 origin、frame、扩展身份和消息 schema，并对每个特权 API 调用按动作授权。

**净化器输出的重新解释（Sanitizer output re-interpretation）**
Signals: dompurify, sanitiz, innerhtml, inner_html, template
查看净化器输出与 DOM 插入之间的每一步：序列化、字符串编辑、克隆、模板采用、重新解析、净化器 hook、矢量图像和 math 命名空间。净化必须是最后一次变换、与插入使用相同的解析模式，且被批准的树或未修改的输出必须就是被插入的内容。

**运行时脚本引入完整性（Run-time script inclusion integrity）**
Signals: script, integrity, importmap, jsonp, cdn
查看脚本标签、动态导入、import map、worker 导入、回调式脚本引入、以及模板和生成 HTML 中的标签加载器。URL 不得来自输入。来自其他主机的字节必须由完整性哈希或自托管的发布资产绑定，且 script-source 策略必须限制 origin。

**对所提供用户字节的主动解释（Active interpretation of served user bytes）**
Signals: upload, content_type, nosniff, content_disposition, svg
查看提供上传或生成字节的 handler 与存储配置。内容类型必须来自服务器允许清单，而不是文件名或客户端元数据。必须设置 no-sniff 头部。标记与矢量图像格式必须使用附件 disposition 或独立的不可信内容 origin。

**扩展存储与页面世界暴露（Extension storage and page-world exposure）**
Signals: chrome, storage, content_script, world, extension
查看 content script 从扩展存储读取什么、又向页面写入或向页面世界（page world）注入什么。秘密和特权状态必须留在后台上下文中。content script 必须把页面 DOM 和页面消息当作不受信任的输入。

**作为读取者的分析采集与会话回放（Analytics capture and session replay as a reader）**
Signals: analytics, gtag, replay, posthog, sentry, data_layer
分析、标签管理和会话回放的初始化及每个事件构造器：对表单值、渲染文本和 URL 的自动采集。敏感输入必须在采集前掩码，事件属性必须来自允许清单，发送必须等待同意状态，并在登出时停止身份关联。

## 通用手法（Universal moves，适用于以上所有）

- 从 DOM、导航、worker、消息和存储的汇（sink）出发，反向追踪到仅浏览器可控和服务器可控的来源。记录本应阻止该路径的浏览器策略。
- 用本地测试 origin 和虚构账户测试账户切换、登出、worker 更新、离线 fallback 和过期标签页状态。不使用生产用户、origin 或共享服务。
- XS-Leaks：只列出由源码和本地浏览器行为证明的谓词。然后指出能消除该预言机的响应头部或渲染选择。

## 验证规则（Validation rules，在此报告任何发现项之前适用）

1. 引用来源、汇、浏览器策略、受影响的 origin/会话、以及可观察的修改或泄露。
2. 原型污染：证明递归写入和安全相关的 gadget。DOM clobbering：证明标记能够存活且被遮蔽的值被使用。
3. service worker 与存储：证明生命周期可达性：攻击者控制的写入或缓存条目必须能到达另一个账户、租户、或稍后的鉴权状态。
4. 消息、CORS、WebSocket 和 XS-Leaks：展示精确的 origin/source 验证和被暴露的受保护状态或动作。确认 CSP、COOP/CORP、cookie 和 SameSite 策略没有已经阻断它。
5. 只有完整的客户端路径加上有界的本地证据才返回 `confirmed`。`needs_validation` 要写明所有者必须验证的精确部署头部、扩展权限、浏览器版本或渲染器行为。
