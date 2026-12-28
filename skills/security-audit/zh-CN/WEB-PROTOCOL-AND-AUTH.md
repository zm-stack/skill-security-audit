# HTTP 协议与认证猎捕（HTTP-Protocol and Authentication Hunting）
Signals: session, cookie, oauth, oidc, saml, jwt, csrf, xsrf, webauthn, passkey, mfa, totp, password, login, logout, redirect_uri, set-cookie, bearer, api[-_]?key, api[-_]?token, *captcha, turnstile, permit_?all, allow_?anonymous, request_?matchers
Path signals: auth, login, session, oauth, saml, sso, cookie, csrf, token, security

#### 何时使用本文件（When to use this file）

当目标在解析、缓存、浏览器认证或身份边界上使用 HTTP 时使用本文件：Web 应用、API、反向代理、CDN、网关、自定义 HTTP 服务器，以及实现会话、JWT、OAuth/OIDC、SAML、密码找回、MFA、passkey、API key 或 mTLS 的服务。与 `ATTACK-CLASSES.md` 配合使用：访问控制审查问的是一个主体是否可以执行某个操作；本文件问的是 HTTP 层或身份层能否混淆该操作所属的主体、请求、保障级别（assurance）或令牌。

从 Phase 1 中挑选攻击类。把大型目标拆分为请求组帧与缓存策略、浏览器认证、联合身份、强认证与找回、服务凭证、以及会话生命周期。位于未被观察的托管代理之后的单个服务器几乎没有可在源码中确认的请求走私（smuggling）面；代理或自定义解析器的面要大得多。

## 核心纪律（Core discipline，包含进该领域每个 agent 提示词）

```
- Framing and cache findings require two interpretations of the same request, response, or key. Name both components and the exact normalized value on each side.
- For every credential, find the signature or secret verification and every binding required for its role: issuer, audience, origin, RP, client, session, principal, resource, assurance, expiry, and one-time state.
- Host, Forwarded, X-Forwarded-*, Origin, Referer, redirect targets, callback state, and request-derived URLs are trust decisions. Trace each to the affected identity or response.
- A missing header, cookie attribute, MFA prompt, or rate limit is not a finding alone. Require an accepted invalid request, cross-principal impact, assurance downgrade, or credential disclosure.
- Classify `confirmed` only from complete source evidence and bounded local request/token tests. Use `needs_validation` when proxy, IdP, browser, certificate, secret, or deployed configuration is required but not visible.
```

## HTTP 组帧与缓存攻击类（HTTP framing and cache attack classes） (subagent_type: `general`)
Signals: cache, etag, vary, forwarded, chunked, smuggl, hostname, proxy, cdn, surrogate, transfer_encoding, content_length

**请求组帧与去同步（Request framing and desynchronization）**
前端与后端在请求长度或头部规范化上不一致。审查多个 `Content-Length` 值、`Transfer-Encoding`、HTTP/2 或 HTTP/3 降级、头部名称规范化、被禁止的连接头部、以及 CR/LF 转换。确认一个组件把哪些字节划给一个请求，而它的对端把哪些字节划给下一个请求。

**通过不入键输入的 Web 缓存投毒（Web cache poisoning through unkeyed input）**
一个请求值改变了缓存内容或安全相关的头部，却不参与缓存键。把缓存键的构造与每个响应变体比较，包括转发的 host/scheme、选定的 cookie、查询规范化、语言/设备头部、以及鉴权状态。同一逻辑适用于每个被复用的结果：代理缓存、框架的静态或增量渲染、memoization、查询结果缓存。列出生产方读取的每一个输入，包括 host、cookie、角色和条件头部：每个要么在键中，要么结果不可复用。客户端头部能否改变缓存对已存条目的处理方式？

**缓存欺骗与私有响应缓存（Cache deception and private-response caching）**
缓存路由把私有动态路径当作公共静态资源，或缓存了其身份与鉴权输入未进入策略的响应。把边缘可缓存性与应用路由解析、后缀/路径参数规范化、以及响应缓存指令相比较。当代理在客户端之间合并或复用工作（合并抓取、上游连接池、共享流）时，一个客户端能否拿到为另一个客户端生成的响应？携带凭证的请求的响应绝不能发给合并等待者，连接在上游错误之后、复用之前必须关闭。

**Host 与转发头部信任（Host and forwarded-header trust）**
不受信任的 host/代理元数据决定了绝对 URL、租户路由、回调、重置链接、缓存键、或鉴权使用的客户端地址。确认谁能提供该头部，以及可信入口是否移除客户端提供的副本。写出设置或覆盖每个此类值的组件，以及它不生效的请求类型。后面组件按同名读取的每种拼写（大小写、`_` 代 `-`、重复项）是否也被移除了？代码验证的是签名断言，还是读取它旁边的明文值？

**响应头部注入（Response-header injection）**
不受信任的数据带着不安全的控制字符或规范化到达 `Location`、`Set-Cookie`、CSP 或另一个响应头部。报告前先验证框架的拒绝行为，并要求安全相关的响应变化。

## 路由与 body 解析器一致性攻击类（Routing and body-parser agreement attack classes） (subagent_type: `general`)
Signals: normaliz, rewrite, authority, multipart, boundary, uri, matcher, middleware

**路径规范化与路由选择混淆（Path normalization and route-selection confusion）**
中间件、代理规则或 WAF matcher 中基于路径的策略，与路由器相比较：百分号解码次数、编码的斜杠与反斜杠、点段、重复斜杠、大小写、尾斜杠、矩阵参数。策略必须在调度器选出的规范路由上求值；有歧义的编码必须被拒绝。

**请求目标与路由权威混淆（Request-target and routing authority confusion）**
请求权威的每个来源：absolute-form 目标、Host、`:authority`、CONNECT 目标、scheme、以及默认端口。重复或冲突的值必须被拒绝。路由、策略和转发的请求必须使用同一个规范权威，userinfo 和 IPv6 字面量形式在每一跳都以相同方式解析。

**Multipart 与 body 格式一致性（Multipart and body-format agreement）**
网关、中间件和 handler 处的 multipart 与双格式 body 处理：校验与存储必须使用同一个严格解析器的结构化结果。重复的 part 名、冲突的 filename 参数、畸形的 boundary、字段与文件的歧义、以及接受集之外的内容类型都要被拒绝。

## 认证覆盖攻击类（Authentication-coverage attack classes） (subagent_type: `general`)
Signals: anonymous, permit_all, public_path, public_route, whitelist, allowlist, skip_auth, no_auth, unauthenticated, login_required, skip_before_action, exclude_path, request_matchers, before_request, middleware, guard, actuator

**公共路径允许清单匹配（Public-path allow-list matching）**
为列出的公共路径跳过认证的中间件和网关规则，必须匹配路由器分发的规范路径的精确分段。裸的、前缀的、后缀的或无锚定的匹配会让 `/public/../admin`、`/admin;.css`、`/admin%2f`、尾斜杠、大小写变化或双重编码跳过认证到达受保护 handler。

**认证层之外的路由（Routes outside the authentication layer）**
比较每个路由的注册位置与认证生效的位置。位于受保护组之外的路由、在顺序敏感的中间件之前、在 fallback 或 catch-all handler 中、或在管理、指标或调试端口上，没有认证。认证必须是默认，公共例外必须显式（Spring `web.ignoring()`、DRF `AllowAny`、只对单个 HTTP 方法生效的规则）。报告一条未经认证到达受保护操作的具名路由，而不是只报模式。

## 浏览器会话攻击类（Browser-session attack classes） (subagent_type: `general`)
Signals: session, cookie, csrf, xsrf, samesite, httponly, logout, fixation, captcha, recaptcha, hcaptcha, turnstile, siteverify

**普通 CSRF（Ordinary CSRF）**
浏览器把环境凭证（ambient credential）发给一个改变状态的端点，而该端点接受的跨站请求没有有效的 anti-CSRF 令牌、same-site 请求绑定或严格的 Origin/Referer 校验。清点每个 cookie 认证的变更操作，包括表单、类 JSON、multipart、方法覆盖和遗留路由。SameSite 只对实际使用的 cookie 和浏览器上下文有效；登录 CSRF 和跨站子资源请求的要求可能不同。

**Session fixation 与失效（Session fixation and invalidation）**
会话标识在登录、切换账户、完成 MFA、impersonation 或其他权限变化时不轮换，或在登出、改密、撤销和停用后仍然有效。检查服务器会话、refresh token、签名 cookie、websocket 状态、缓存副本和 fallback 端点。

**Cookie 范围与传输（Cookie scope and transport）**
敏感 cookie 的 `Domain` 或 `Path` 过宽、能跨越不安全传输、或与另一个组件以不同方式选择的同名 cookie 冲突。单纯缺失标志仍是加固说明，除非现实的较低信任 origin、网络位置或浏览器路径能够获得或替换该凭证。

**挑战令牌验证（Challenge-token verification）**
CAPTCHA 或 bot 挑战令牌只在浏览器里检查，或服务器不携带 secret 调用验证 API 就接受它。服务器必须检查结果、预期的 action 和 hostname、单次使用和有效期，并且当验证失败或不回答时必须拒绝请求。

## 联合身份攻击类（Federated-identity attack classes） (subagent_type: `general`)
Signals: oauth, oidc, saml, jwt, jwks, claim, assertion, idp, issuer, audience, nonce, callback, redirect_uri

先确立角色。授权服务器（authorization server）的控制（如 redirect 允许清单和授权码签发）不属于依赖方（relying-party）客户端。验证与绑定缺陷属于消费该工件的组件。

**JWT 验证与声明绑定（JWT verification and claim binding）**
检查签名验证、服务器固定的算法与密钥来源，然后是 `exp`、`nbf`、`aud`、`iss`。把 `kid`、`jku`、`x5u` 当作不受信任的密钥选择器来审查，还有重复/头部规范化、以及只解码不验证的路径。为另一个服务签发的有效令牌在这里无效，即使它由受信任的签发者签名。

**OAuth/OIDC 请求与回调绑定（OAuth/OIDC request and callback binding）**
目标是授权服务器时，验证 `redirect_uri` 的精确所有权；与会话绑定的 `state`；适用时的 PKCE 与授权码绑定；ID token 的签发者/受众/签名/nonce；以及多提供商流程中选定 IdP 的绑定。比较初次回调、重试、移动端/深链接、以及账户关联路由。

**SAML 签名对象与断言绑定（SAML signed-object and assertion binding）**
确保被验证签名的元素就是被用作身份的元素。审查未签名/fallback 路径、安全的 XML 解析器配置、规范化差异、以及新鲜度/绑定字段（有效期窗口、受众/接收者、请求关联、重放状态）。

## MFA、passkey 与账户过渡攻击类（MFA, passkey, and account-transition attack classes） (subagent_type: `general`)
Signals: mfa, totp, otp, passkey, webauthn, fido, authenticator, aaguid, recovery, enroll, step_up, attest, posture, device

**MFA 注册与保障降级（MFA enrollment and assurance downgrade）**
注册、更换、停用、恢复码生成、受信设备创建和 fallback 登录都要求预期的先行保障。检查有效的第一因子不能在缺少策略要求的新认证时注册或替换第二因子，以及被停用或过期的因子不再给会话授权。

**Step-up 绑定与绕过（Step-up binding and bypass）**
一次成功的挑战升级的是错误的会话、账户、租户、动作或 API 请求，或一条替代路径省略了保障检查。把挑战绑定到主体、当前会话、保障目标、要求的操作或资源、有效期、以及一次性完成。比较 UI、API、批量、恢复和续接流程的路径。

**WebAuthn 与 passkey 验证（WebAuthn and passkey verification）**
注册时，把挑战、RP ID、预期 origin、凭证、user/userHandle、算法、以及策略要求的用户验证绑定到发起会话。认证时，验证挑战、RP/origin、凭证成员、签名、以及预期的用户存在/验证。检查账户发现与关联流程中的 userHandle 或凭证到账户的混淆。签名计数器的处理只有在产品把回退视为克隆信号时才有意义。

**账户关联与身份碰撞（Account linking and identity collision）**
向现有账户添加 IdP、passkey、邮箱、电话、设备或外部账户，必须要求当前的已认证会话、新身份的已验证所有权、策略要求的 step-up、以及绑定到发起关联的那个账户的回调状态。审查解除关联/重新关联和邀请接受路径中已验证标识或租户的碰撞。

**密码重置与更广的找回（Password reset and broader recovery）**
恢复令牌、客服/管理员恢复、备份码、设备迁移、以及邮箱或电话变更常常成为最弱的认证路径。验证令牌随机性、用户/动作绑定、有效期、一次性状态、速率/记账控制、投递 URL 信任、以及对先前令牌和会话的失效。只揭示公开账户存在性的不同响应不自动构成安全发现项。

**设备注册与证明绑定（Device enrollment and attestation binding）**
设备注册、attestation 与受信设备检查：服务器必须验证证明的签发者、服务器签发的 nonce、以及对设备密钥的持有，把设备记录绑定到注册会话和账户，并在账户变更时撤销它。客户端声明的设备标识或可复制的 cookie 不是证明。客户端软件报告的事实（设备状态、OS 或应用版本、位置、客户端类型）是客户端输入，除非有经证明的密钥对其签名。策略必须写明这一点，且必须有服务器端检查支撑。

## API key 与 mTLS 攻击类（API-key and mTLS attack classes） (subagent_type: `general`)
Signals: apikey, api_key, api_token, permission, scope, grant, mtls, certificate, x509, tls, spiffe, client_cert

**API key 范围与资源绑定（API-key scope and resource binding）**
一个 key 能认证到比其服务器端记录所授权更宽的租户、资源、动作或环境，或请求参数覆盖了这些绑定。审查 key 查找、前缀/全 secret 验证、可发布 key 与秘密 key 之间的类型混淆、范围检查、轮换、撤销缓存、以及批量端点。

**API key 暴露与不安全传输（API-key exposure and unsafe transport）**
key 出现在客户端 bundle、URL、重定向、日志、错误路径、构建工件、或较低信任主体可访问的响应中。被称为 key 的公共标识不是秘密。确认 key 类型及泄露所换得的权限。

**mTLS 对端与应用身份混淆（mTLS peer and application-identity confusion）**
进程信任来自任意网络对端的客户端证书身份头部、验证了链却把攻击者可影响的 subject 文本错误映射到账户、或接受了错误信任域、扩展用途、受众或有效期策略的证书。受信代理终结 mTLS 时，验证只有该代理能连接、它移除了传入的身份头部、且后端把净化后的身份绑定到请求。当一张证书、一个会话缓存或 ticket 密钥服务多个主机、租户或协议时，为其中一个建立的会话能否用于另一个？TLS 服务器名必须绑定到请求随后选择的主机和租户，会话恢复（resumption）时也一样。

**证书生命周期 fallback（Certificate lifecycle fallback）**
过期、撤销、缺失或续期失败的证书导致静默回退到仅 bearer 或匿名运行，或长寿命的池化连接在撤销后保留授权。缺失的部署撤销数据使结果为 `needs_validation`；仓库内的 fail-open 分支可在源码中确认。

## 更多攻击类（More attack classes） (subagent_type: `general`)

**媒体类型、版本与方法覆盖的解释（Media-type, version, and method-override interpretation）**
Signals: content_type, api_version, media_type, accept, method_override
媒体类型、位于路径、头部或查询中的 API 版本选择器、以及方法覆盖输入。校验器、鉴权层和 handler 必须从同一个请求推导出相同的解析器、schema 版本和方法；缺失、重复或未注册的值必须被拒绝，而不是发给默认或遗留解析器。

**发送方约束令牌与证明绑定（Sender-constrained token and proof binding）**
Signals: dpop, jkt, cnf, proof, sender_constrained
发送方约束令牌与签名请求的验证者：证明必须在该令牌绑定的密钥下验证通过，并覆盖方法、本服务器所见的目标 URI、新鲜度、以及一次性标识符。任何路由都不得把同一令牌当作普通 bearer 接受。

**账户生命周期与标识符重新分配（Account lifecycle and identifier reassignment）**
Signals: deprovision, scim, deactivat, offboard, reassign
停用、删除、去配置（deprovision）、合并、恢复和标识符重新分配的处理器，包括目录同步端点：一个事务必须撤销该账户的每个密码、key、因子、受信设备、会话、外部主体关联和成员资格，且被释放的邮箱、用户名或 subject 不得再解析到旧凭证。

**可重放凭证轮换与验证者缓存（Replayable credential rotation and verifier caches）**
Signals: refresh_token, rotat, reuse, token_family
refresh 处理器、登录验证者和认证结果缓存：refresh token 必须单次使用并原子轮换，重用时撤销整个家族；存储的哈希绝不能被当作证明接受；缓存条目必须以完整凭证和目标为键。

**密码设置与验证路径一致性（Password set and verify path consistency）**
Signals: password, bcrypt, argon2, scrypt, pbkdf2
每条设置或检查密码的路径（注册、修改、管理员重置、导入、遗留哈希迁移）：每条都必须应用相同的服务器端策略、规范化和长度处理，修改时要求当前密码或新证明，并拒绝默认值或空值。

**尝试计数器与锁定滥用（Attempt counters and lockout abuse）**
Signals: attempt, lockout, brute, failed_login
登录、一次性代码、恢复码和 key 检查上的尝试计数器：限制必须以服务器推导的账户和客户端值为键，被验证同一秘密的所有路由共享，且不被新挑战重置。锁定不得让第三方无限期拒绝所有者。

**Cookie 完整性（Cookie integrity）**
Signals: cookie, signed_cookie, unsign, hmac, tamper
承载身份、角色、租户或保障的 cookie：值必须是对服务器端会话的不透明引用，或携带由服务器持有密钥生成的完整性标签，并在读取任何字段之前验证。仅客户端可读的标识符不得用于选择账户。

**邀请、推荐与转移的接受（Invite, referral, and transfer acceptance）**
Signals: invit, referr, transfer, ownership
邀请、推荐和所有权转移的接受处理器：接受时必须重新检查签发者仍持有权限，接收者、角色和目标取自存储的工件而非请求字段，拒绝自我推荐，强制有效期，并在同一事务中一次性消费该工件。

**证书路径与服务身份验证（Certificate path and service-identity validation）**
Signals: x509, verify_peer, insecure_skip_verify, reject_unauthorized, trust_store, hostname
每个客户端中的自定义证书验证回调、信任库加载和主机名匹配器：平台验证器必须针对预期的锚点和用途构建路径，被检查的名称必须是原始连接目标，且池化连接不得服务另一个名称。

**TLS 配置与降级（TLS profile and downgrade）**
Signals: tls, ssl, cipher, min_version, starttls
每个客户端和服务器上的 TLS 上下文构建与协议升级代码：一个集中配置必须设定最低版本和密码套件列表，升级被拒绝或剥离时 fail closed，绝不以明文重试，且只对标记为可重放安全的操作接受早期数据（early data）。

**设备身份生命周期（Device identity lifecycle）**
Signals: device, factory_reset, claim, serial_number, provision
设备注册、认领、恢复出厂和所有权转移处理器：引导凭证必须每设备唯一、单次使用、且不从序列号或地址推导；重置必须擦除密钥和绑定；注册表必须在同一事务中撤销前所有者的凭证。

**方法覆盖与动词路由混淆（Method Override and verb-routing confusion）**
Signals: method_override, http_method, verb, allowed_methods
方法覆盖头部、查询或 body 字段、以及 HEAD、OPTIONS 或未知方法的 fallback：找到有效方法被固定的位置。鉴权、CSRF、缓存和网关规则必须使用与 handler 相同的最终方法；覆盖必须被禁用，或在每项策略检查之前应用。

**HTTP 版本翻译边界（HTTP version translation boundary）**
Signals: h2c, http2, http3, quic, pseudo, trailer
H2/H3 到 H1 的翻译器、h2c 升级和跨版本重试路径：伪头部的数量与顺序、连接特定字段、trailer、以及字段名和值中的控制字符。翻译器必须先验证，再从解析出的字段重建下游消息；被禁止的字段和字符必须在分发之前拒绝。

**服务器生成的重定向目标（Server-generated redirect target）**
Signals: redirect, location, trailing_slash, canonical
服务器或代理在没有重定向参数时生成的重定向（尾斜杠、规范 host、scheme 升级、区域设置、登录返回）：把请求路径和 host 追踪进 `Location`。目标必须使用配置的权威，不得以 `//` 或 `/\` 开头，且必须用客户端使用的解析器验证。

**缓存变体与内容协商混淆（Cache variant and content-negotiation confusion）**
Signals: vary, negotiat, revalidat, not_modified, accept
缓存对 `Vary`、`Accept-*`、编码、区域和设备选择器的处理，以及 304 重验证元数据的合并。源站用来选择表示形式的每个选择器必须以一种规范形式进入键；304 只能更新它所验证的那个变体。

**Range、压缩与部分响应身份（Range, compression, and partial-response identity）**
Signals: range, content_range, partial, gzip, brotli, compress
同时压缩或做变换的缓存或代理中的 Range 与部分内容处理：206 存储、range 合并、验证器、编码与解码偏移。部分对象必须以单一的表示身份（编码和强验证器）为键并合并；存储的 206 绝不能回答完整响应的查找。

**豁免方法上的状态改变（State change on an exempt method）**
Signals: csrf, exempt, safe_methods, ignore_methods
注册为 GET、HEAD 或 OPTIONS 的路由，以及请求伪造中间件豁免的方法：列出其 handler 写状态、发消息或改会话的每一个。每个这样的路由必须使用非安全方法，或带上与其同类路由相同的令牌或 origin 检查。

**同站兄弟 origin（Same-site sibling origin）**
Signals: samesite, same_site, cookie_domain, subdomain
没有 token 或 Origin 检查的路由上的 Cookie Domain 和 SameSite 属性：SameSite 不能阻止来自同一站点另一个 origin 的请求。在兄弟主机可能持有较低信任内容的地方，每个变更操作必须有会话绑定的 token 或精确的 Origin 比较。

**令牌绑定与检查位置（Token binding and check position）**
Signals: csrf, xsrf, antiforgery, token_header, synchronizer
token 检查本身：期望值来自哪里、检查在哪里运行。token 必须绑定到调用者的会话，缺失或空 token 必须失败，且检查必须在方法覆盖和 body 解析选定最终 handler 之后运行。

**Cookie 之外的环境凭证（Ambient authority other than cookies）**
Signals: basic_auth, authenticate, client_cert, ntlm, kerberos
由 HTTP 认证、客户端证书或网络位置而非 cookie 认证的浏览器可达路由：浏览器也会把这些附加到跨站请求上。每条改变状态的路由都必须要求会话绑定的 token 或精确的 Origin 检查，如同 cookie 认证的路由一样。

**与 cookie 比较的令牌（Cookie-compared token）**
Signals: double_submit, csrf_cookie, xsrf_cookie, cookie
把请求字段与 cookie 值进行比较的 token 方案：能为父域写 cookie 的一方同时提供两个值。cookie 值必须用会话绑定的密钥签名，或期望值必须来自服务器端的会话状态。

**内容类型作为唯一防线（Content type as the only defence）**
Signals: content_type, urlencoded, multipart, body_parser, text_plain
改变状态路由上的 body 解析器：哪些内容类型能到达 JSON 或表单解码器。以仅 JSON 的 body 作为防线的路由，必须在解码之前拒绝 form、multipart 和 text 内容类型。宽松的内容类型处理会移除该防线。

**会话前的登录与关联路由（Pre-session login and link routes）**
Signals: login, sso, link_account, magic_link, account_link
在会话建立之前运行的登录、单点登录回调和账户关联路由：那里的伪造请求会把浏览器绑定到另一方选择的账户。每条路由在设置会话之前，都必须检查绑定到本浏览器的会话前 token 或 state 值。

**浏览器动作背后的服务器端抓取（Server-side fetch behind a browser action）**
Signals: server_action, loader, image_proxy, og_image, fetch
从浏览器获取 URL 的 server action、渲染 loader、图片与链接代理、以及 backend-for-frontend 路由：服务器必须应用自己的目标策略，相对值要相对固定的 base 而不是请求头解析，且服务器凭证只附加到固定的后端。

## 通用手法（Universal moves，适用于以上所有）

- 对每个凭证和挑战走一遍：签发 → 存储 → 传输 → 消费 → 刷新 → 撤销。比较正常、错误、重试、迁移、遗留和切换账户的路径。
- 列举通往同一身份的每扇门和通往同一敏感操作的每条路由。有效策略是最弱的并行路径，不是最精致的 UI。
- 并排对比解析器、代理、路由器、缓存和应用的规范化。做本地验证时，向每个组件喂相同的、有界的请求夹具，而不是向线上部署发流量。
- 找回与关联：画出账户的前/后图。每条边必须写明当前主体、新身份的证明、要求的保障、回调/会话绑定、以及撤销效果。

## 验证规则（Validation rules，在此报告任何发现项之前适用）

1. 应用源码可见性闸门。代理链、边缘缓存键、IdP 策略、证书信任、浏览器 cookie 行为、秘密和已部署的认证模式可能在仓库之外。记录精确的 `needs_validation` 候选，而不是断言缺失基础设施的行为。
2. 组帧与缓存类发现项：说出两个组件和分歧的解析/键。用有界的本地夹具确认跨请求、跨用户或私有响应的影响。
3. 令牌、MFA、passkey、账户关联、找回、API key 和 mTLS 类发现项：引用验证代码行以及缺失的主体/会话/资源/origin/受众/动作/保障绑定。证明服务器接受无效的转换或凭证。
4. CSRF：说出环境凭证、改变状态的路由、被接受的跨站请求形态、浏览器 cookie 策略、以及缺失的有效检查。只读动作和需要非环境 bearer token 的路由不算。
5. 验证框架和库的默认值。版本或配置未知时用 `needs_validation`；不要把未验证的 critical 主张降级为较低严重级别的 confirmed 发现项。
6. 只有具备完整的源码追踪和可观察的未授权身份、状态或泄露，才返回 `confirmed`。`needs_validation` 要写明缺失的事实，以及能解决它的安全的本地或所有者可观察检查。
