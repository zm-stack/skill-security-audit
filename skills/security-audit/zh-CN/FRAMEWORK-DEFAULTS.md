# 框架与服务器安全默认值（Framework and server security defaults）

单元评审的规划器和 diff 审查的数据包构建器（`framework-defaults.cjs`）只在单元的某个文件、或某个被变更的文件是某框架或服务器的配置时，才把该框架的章节放进数据包。一个文件是配置，当其路径匹配 `Files:` 的某个模式，并且——当章节有 `Imports:` 行时——其文本含有其中某个文本。不含 `/` 的模式匹配文件名；含 `/` 的模式匹配路径末尾；`*` 匹配除 `/` 外的任意字符。

每个章节列出要检查的安全默认值。默认值在配置没有设置它时适用。默认值可能随版本变化：在锁文件或构建文件中读取版本。按 `Candidate rules` 的要求引用每一步。

## Superset
Files: superset_config.py

- CSRF：`WTF_CSRF_ENABLED` 默认开启。`WTF_CSRF_EXEMPT_LIST` 加入的每个视图或 API 都没有 CSRF 检查。
- 秘密：默认 `SECRET_KEY` 和默认 `GUEST_TOKEN_JWT_SECRET`（`test-guest-secret-change-me`）是公开的。文件中的密钥就在仓库里。
- 会话 cookie：`SESSION_COOKIE_SECURE` 默认关闭；`SESSION_COOKIE_SAMESITE` 为 `Lax`。
- 匿名与新用户：`AUTH_ROLE_PUBLIC` 或 `PUBLIC_ROLE_LIKE` 给未登录的用户授予权限。`AUTH_USER_REGISTRATION` 让任何人用 `AUTH_USER_REGISTRATION_ROLE` 创建账户。
- 功能开关：`ENABLE_TEMPLATE_PROCESSING` 在 SQL 中运行 Jinja；`EMBEDDED_SUPERSET` 接受害客令牌。`PREVENT_UNSAFE_DB_CONNECTIONS`（默认开启）阻止 SQLite 和其他本地数据库。
- CORS 与头部：`ENABLE_CORS` 加上允许任意来源携带凭证的 `CORS_OPTIONS`；`TALISMAN_ENABLED` 关闭会移除 CSP 和安全头部。
- 调试与代理：`DEBUG` 或 `FLASK_DEBUG` 开启；`ENABLE_PROXY_FIX` 信任 `X-Forwarded-*` 头。

## Django
Files: settings.py, settings/*.py
Imports: INSTALLED_APPS, django

- 调试与主机：`DEBUG = True` 显示设置和堆栈跟踪。`ALLOWED_HOSTS = ['*']` 关闭主机检查：密码重置链接和绝对 URL 取攻击者的 `Host` 头。
- CSRF：`django.middleware.csrf.CsrfViewMiddleware` 必须在 `MIDDLEWARE` 中。每个 `@csrf_exempt` 视图和 `CSRF_TRUSTED_ORIGINS` 的每个条目检查更弱。`CSRF_COOKIE_SECURE` 默认关闭。
- 会话 cookie：`SESSION_COOKIE_SECURE` 默认关闭；`SESSION_COOKIE_SAMESITE` 为 `Lax`。`SESSION_ENGINE` 签名 cookie 配 `PickleSerializer` 会从泄露的 `SECRET_KEY` 运行代码。
- 代理与 TLS：`SECURE_PROXY_SSL_HEADER` 和 `USE_X_FORWARDED_HOST` 在没有代理移除这些头部时，信任客户端可设置的头部。`SECURE_SSL_REDIRECT` 和 `SECURE_HSTS_SECONDS` 默认关闭。
- 管理后台：`django.contrib.admin` 在 `INSTALLED_APPS` 中，及其 URL 在 URL 配置中。
- 模板：`TEMPLATES` 的 `OPTIONS` 中 `'autoescape': False` 关闭每个模板的 HTML 转义。
- CORS（`django-cors-headers`）：`CORS_ALLOW_ALL_ORIGINS` 或宽泛的 `CORS_ALLOWED_ORIGIN_REGEXES` 配 `CORS_ALLOW_CREDENTIALS`。

## Flask
Files: *.py
Imports: Flask(__name__, app.config[, app.config.from_

- 调试：`app.run` 中的 `debug=True`、`FLASK_DEBUG` 或 `DEBUG` 开启 Werkzeug 调试器，它会执行代码。
- CSRF：Flask 没有 CSRF 保护。表单或 cookie 认证的 API 需要 Flask-WTF 的 `CSRFProtect`；每个 `@csrf.exempt` 视图没有。
- 会话：会话是客户端可读的 cookie，用 `SECRET_KEY` 签名；仓库中的密钥让任何人伪造会话。`SESSION_COOKIE_SECURE` 默认关闭，`SESSION_COOKIE_SAMESITE` 默认为 `None`。
- 限制与主机：`MAX_CONTENT_LENGTH` 默认无限制。Flask 3.1 之前没有主机检查；`TRUSTED_HOSTS` 默认未设置。
- 模板：Flask 只对 `render_template_string` 和名称以 `.html`、`.htm`、`.xml`、`.xhtml`（Flask 2.2.3 起也包括 `.svg`）结尾的模板开启转义。其他模板不转义。
- 代理：`ProxyFix` 的信任跳数多于真实代理时，信任客户端的 `X-Forwarded-*` 头。
- CORS（`flask-cors`）：`CORS(app)` 允许每个来源；配 `supports_credentials=True` 时任何站点都能读取已登录用户的回复。

## Rails
Files: config/application.rb, config/environments/*.rb, config/initializers/*.rb
Imports: Rails.application, Rails::Application

- CSRF：Rails 5.2 起 `ActionController::Base` 默认开启 `protect_from_forgery`。每个 `skip_forgery_protection`、`skip_before_action :verify_authenticity_token` 和 `protect_from_forgery with: :null_session` 削弱它。`ActionController::API` 没有。
- 主机：`config.hosts` 默认只在开发环境检查主机；生产环境除非自己设置，否则没有主机检查。
- 错误：生产环境中 `config.consider_all_requests_local = true` 显示堆栈跟踪。
- TLS 与 cookie：`config.force_ssl` 设置安全 cookie 和 HSTS；检查生产环境是否设置它。检查 `config.session_store` 的 `same_site` 和 `secure`。
- 秘密：仓库文件中的 `secret_key_base` 让任何人签名 cookie。应用未设置且 `load_defaults` 低于 7.0 时，`cookies_serializer` 为 `:marshal`。值为 `:marshal`、`:hybrid` 或以 `_allow_marshal` 结尾时，用已知密钥签名的 cookie 会执行代码。
- CORS（`rack-cors`）：`origins '*'` 或宽泛模式配 `credentials: true`。

## Spring Boot
Files: application.properties, application.yml, application.yaml, application-*.properties, application-*.yml, application-*.yaml, bootstrap.yml, bootstrap.properties

- Actuator：Spring Boot 2.5 及以后默认只通过 HTTP 暴露 `health`（更早版本还有 `info`）。`management.endpoints.web.exposure.include` 取 `*`、`env`、`heapdump`、`threaddump`、`loggers` 或 `jolokia` 会给出秘密或控制。检查 `management.server.port` 以及安全规则是否覆盖 actuator 路径。
- 控制台：`spring.h2.console.enabled=true` 运行 SQL 并可能运行代码；`spring.h2.console.settings.web-allow-others=true` 向网络开放它。`spring.devtools.remote.secret` 开启远程 devtools。
- CSRF：Spring Security 默认检查 CSRF。在安全配置中搜索 `csrf().disable()`、`csrf(c -> c.disable())` 或 `ignoringRequestMatchers`。
- 会话 cookie：`server.servlet.session.cookie.secure` 和 `same-site` 默认未设置。
- 错误：`server.error.include-stacktrace`、`include-message` 和 `include-exception` 设为 `always` 时暴露内部信息。
- 代理：`server.forward-headers-strategy` 信任 `X-Forwarded-*` 头。

## Express
Files: *.js, *.mjs, *.cjs, *.ts, *.mts, *.cts
Imports: express()

- CSRF：Express 没有 CSRF 保护。更改状态的 cookie 认证路由需要令牌、`Origin` 检查或 `SameSite` cookie。
- 代理：`trust proxy` 默认关闭。`app.set('trust proxy', true)` 使 `req.ip`、`req.protocol` 和 `req.hostname` 取自客户端可设置的头部。
- 会话（`express-session`）：`cookie.secure` 关闭且 `sameSite` 默认未设置；默认 `MemoryStore` 不用于生产。检查 `secret`。
- 错误：`NODE_ENV` 不是 `production` 时，默认错误处理器发送堆栈跟踪。
- CORS（`cors`）：`cors()` 允许每个来源；`origin: true` 反射任意来源，配 `credentials: true` 时任何站点都能读取已登录用户的回复。
- 静态文件与解析器：对包含源码或秘密的目录启用 `express.static`；`express.json` 和 `express.urlencoded` 的大小限制。

## Vite 转换的代码（Vite-transformed code）
Files: *.js, *.mjs, *.cjs, *.ts, *.mts, *.cts, *.jsx, *.tsx, *.astro, *.svelte, *.vue
Imports: import.meta.env.DEV, import.meta.env.PROD, import.meta.env.MODE
Kind: supplement

- 模式标志：`import.meta.env.DEV` 是 `PROD` 的反面，`PROD` 只在构建时 `NODE_ENV` 为 `production` 才为真。普通 `vite build` 设置 `production`；显式设置其他值的 `NODE_ENV`（shell、CI、镜像）、或 `.env.[mode]` 文件中的 `NODE_ENV=development`，会使构建产物中的 `DEV` 为真。跟踪每个发布构建是否注册或暴露了 `DEV` 门控的内容。
- 模式名：`--mode` 设置 `MODE` 并加载 `.env.[mode]`，但不改变 `NODE_ENV`；对 `MODE` 和对 `DEV` 的检查可能不一致。
- 框架：Astro、SvelteKit 和 Nuxt 添加自己的标志和客户端前缀（`PUBLIC_`、`$app/environment`、`import.meta.dev`）；检查框架及其构建目标。
- 客户端变量：带 `envPrefix` 前缀（默认 `VITE_`）的变量以字符串形式到达客户端代码；把它们当作公开的。

## nginx
Files: nginx.conf, nginx/*.conf, conf.d/*.conf, sites-enabled/*, sites-available/*, *.nginx
Imports: server_name, proxy_pass, location, listen

- 路径：`location` 中不带末尾 `/` 的 `alias`（`location /static { alias /data/static/; }`）允许用 `/static../` 读取父目录。带 URI 的 `proxy_pass` 发送解码、清理后的路径；不带 URI 时发送原始路径：检查上游与 `location` 对同一路径做决定。
- 头部：`$uri` 和 `$document_uri` 是解码后的：在 `return`、重定向或头部中它们让 `%0d%0a` 追加头部；使用 `$request_uri`。`$proxy_add_x_forwarded_for` 保留客户端的 `X-Forwarded-For`。宽泛范围的 `set_real_ip_from` 信任任何人发送的客户端地址。
- 继承：`location` 中的 `add_header` 丢弃 `server` 块的每个 `add_header`，包括安全头部。
- 主机：带未知 `Host` 的请求进入 `default_server`，或第一个 `server` 块。
- 访问：`allow`、`deny`、`auth_request` 和 `internal` 的顺序与作用域；`autoindex on`。

## Caddy
Files: Caddyfile, *.caddyfile, caddy.json, caddy*.json, caddy*.yaml, caddy*.yml

- 路径：`path` 匹配器比较解码、清理后且不区分大小写的路径。读取原始路径的上游（`%2F`、大小写差异）可以到达匹配器没有守卫的路径。
- 顺序：`route` 块之外，Caddyfile 按固定顺序排序指令，而不是按文件中的顺序。检查 `forward_auth`、`basic_auth` 或拒绝请求的 `respond` 是否在每条路径的 `reverse_proxy` 之前运行。
- 代理头部：`reverse_proxy` 只从 `trusted_proxies` 接受客户端的 `X-Forwarded-*`。宽泛的 `trusted_proxies` 信任客户端。
- Admin API：默认监听 `localhost:2019` 且无认证。`admin` 写另一个地址会开放它。
- 文件：`file_server browse` 列出目录；`hide` 是唯一的过滤器。
- TLS：`auto_https off` 或 `http://` 站点地址关闭 HTTPS 和重定向。

## Envoy
Files: envoy.yaml, envoy.yml, envoy.json, envoy*.yaml, envoy*.yml, envoy*.json
Imports: static_resources, listeners, envoy.

- 路径：`normalize_path` 和 `merge_slashes` 默认关闭，`path_with_escaped_slashes_action` 保留 `%2F`。路由或 `RBAC` 规则便对与上游所读不同的路径做决定。
- 客户端地址：`use_remote_address` 关闭且 `xff_num_trusted_hops` 默认为 0；检查 `RBAC` 规则或上游把什么当作客户端地址。
- 过滤器：`ext_authz` 配 `failure_mode_allow: true` 在授权服务失败时放行请求。检查授权过滤器位于路由过滤器之前，且在每个监听器和路由上。
- 管理：非回环地址上的 `admin` 接口给出 `/config_dump`、`/quitquitquit` 和运行时更改。
- 头部：`headers_with_underscores_action` 默认允许带 `_` 的名称：上游可能把 `x_user` 读作 `x-user`。

## Cloudflare Workers (wrangler)
Files: wrangler.toml, wrangler.json, wrangler.jsonc, wrangler.*.toml, wrangler.*.json, wrangler.*.jsonc
<!-- Sources: https://developers.cloudflare.com/workers/configuration/routing/workers-dev/ https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/ https://developers.cloudflare.com/workers/wrangler/configuration/ https://developers.cloudflare.com/workers/configuration/secrets/ https://developers.cloudflare.com/workers/configuration/compatibility-flags/ https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/rpc/ https://developers.cloudflare.com/workers/static-assets/routing/worker-script/ https://developers.cloudflare.com/workers/configuration/cloudflare-access/ -->

- 主机：每条 route、自定义域、`workers.dev` URL 和 Preview URL 运行相同的代码。未设置 `routes` 时 `workers_dev` 开启。`workers_dev = false` 仍保留 Preview URL；`preview_urls = false` 关闭它们。前面的 Access、WAF 规则和头部必须覆盖每个主机。
- 秘密：`vars` 中或文件中的值就在仓库里。秘密来自 `wrangler secret put`。`.dev.vars` 和 `.env` 不得提交。
- 环境：`[env.*]` 不继承绑定或 `vars`。预览或 staging 环境不得绑定生产数据。
- 兼容性：日期和标志改变运行时行为。没有 `global_fetch_strictly_public` 时，对 Worker 所在 zone 的 `fetch()` 跳过其前门。
- 绑定：账户中的任何 Worker 都能绑定一个具名 `entrypoint` 并调用其公共方法。
- 资产：没有 `run_worker_first` 时，静态文件不经 Worker 及其认证直接服务。

## Cloudflare Pages 与静态资产（Cloudflare Pages and static assets）
Files: _headers, _redirects, _routes.json
<!-- Sources: https://developers.cloudflare.com/workers/static-assets/headers/ https://developers.cloudflare.com/pages/configuration/headers/ https://developers.cloudflare.com/pages/configuration/redirects/ https://developers.cloudflare.com/pages/functions/routing/ https://developers.cloudflare.com/pages/configuration/preview-deployments/ -->

- 范围：`_headers` 和 `_redirects` 不适用于 Worker 代码、Pages Functions 或 `_worker.js` 的响应。那些头部由代码设置。
- `_headers`：匹配一条路径的规则合并；`! Name` 移除一个头部；带绝对 URL 的规则只匹配该主机。CSP、HSTS 和 frame 规则必须覆盖每个路径和主机。
- `_redirects`：以 `:splat` 或占位符开头的目的地可以前往任意主机。第一个匹配胜出。
- `_routes.json`：`exclude` 胜过 `include`。被排除的路径是静态资产：Functions 和 `_middleware` 认证不运行。
- 预览：`pages.dev` 上的预览和分支 URL 是公开的，除非为它们开启了 Access。
- 失败开放：达到 Functions 请求限制时，此设置不经 Functions 直接服务静态资产。

## 其他无服务器与静态托管平台（Other serverless and static-hosting platforms）
Files: vercel.json, netlify.toml, firebase.json, fly.toml, serverless.yml, serverless.yaml, amplify.yml, render.yaml, staticwebapp.config.json
<!-- Generic questions for platforms without a section of their own. They state no default: read the platform documentation for the version in use. -->

- 主机：平台除了配置的域之外还发布哪些名称（默认子域、预览或分支 URL、版本 URL）？访问策略必须覆盖每一个。
- 绑定与环境：每个环境获得哪些资源和秘密？预览或测试环境不得到达生产数据。
- 静态路径：平台不经运行代码、因而不经其认证，直接服务哪些路径？
- 秘密：文件中或明文配置变量中的秘密值就在仓库里。

## cloudflared
Files: config.yml, config.yaml, cloudflared*.yml, cloudflared*.yaml, cloudflared/*.yml, cloudflared/*.yaml
Imports: ingress:, credentials-file:, tunnel:
<!-- Sources: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/configure-tunnels/local-management/configuration-file/ https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/configure-tunnels/cloudflared-parameters/origin-parameters/ -->

- Ingress：规则从先到后匹配；最后一条是兜底。兜底指向一个服务而非 `http_status:404` 时，为路由到该隧道的每个主机名服务它。
- 路径：`path` 是正则表达式；没有 `^` 和 `$` 时随处匹配。源站收到完整路径；匹配前的规范化默认关闭。
- TLS：`noTLSVerify: true` 接受任意源站证书。顶层 `originRequest` 应用于每条规则。
- Access：`originRequest.access` 配 `required: true`、`teamName` 和 `audTag` 使 cloudflared 检查 Access 令牌。没有它时，源站依赖每个主机名各自的 Access 应用。
- 服务：`tcp://`、`ssh://`、`rdp://`、`unix:` 和私有网络路由到达内部主机。
- 秘密：凭证文件和隧道令牌运行隧道。它们不得在仓库中。

## Terraform (cloudflare provider)
Files: *.tf, *.tf.json
Imports: cloudflare/cloudflare, cloudflare_
<!-- Sources: https://developers.cloudflare.com/cloudflare-one/access-controls/policies/ https://developers.cloudflare.com/ssl/origin-configuration/ssl-modes/flexible/ https://developers.cloudflare.com/fundamentals/reference/http-headers/ https://developers.cloudflare.com/fundamentals/api/get-started/keys/ https://developers.cloudflare.com/terraform/ -->

- Access 策略：`bypass` 关闭认证和日志。`everyone`、宽泛的 `email_domain`、单独的一次性 PIN、`any_valid_service_token` 放进过多对象。Include 是 OR，require 是 AND。
- Access 应用：域和路径必须覆盖应用的每个主机，包括 `workers.dev` 和预览主机。
- 状态：服务令牌和隧道秘密、API 令牌和明文绑定进入状态文件。检查谁能读它。
- TLS：zone 设置 `ssl` 为 `flexible` 或 `off` 使源站流量走 HTTP；Authenticated Origin Pulls 与它们不兼容。
- 规则：WAF `skip` 规则、或基于 `CF-Worker` 或 `X-Forwarded-For` 等头部的规则，削弱其后的规则。使用 `cf.worker.upstream_zone`。
- 暴露：宽泛的 Worker 路由；`proxied = false` 的记录暴露源站；宽泛的 API 令牌；Global API Key（`api_key` 配 `email`）。

## Durable Objects
Files: *.js, *.mjs, *.cjs, *.ts, *.mts, *.cts
Imports: DurableObject, idFromName, getByName
<!-- Sources: https://developers.cloudflare.com/durable-objects/best-practices/rules-of-durable-objects/ -->

- 身份：`idFromName(name)` 和 `getByName(name)` 为一个名称给出一个对象。来自请求输入的名称会到达另一个用户的对象；用已认证的用户和租户构造它。
- 可达：持有绑定的代码可达任意对象，且每个公共方法都是 RPC 方法。对象信任其调用者：Worker 必须先认证并传递身份，而不是客户端头部。
- 输入：对象验证方法参数和 WebSocket 消息，包括休眠之后。
- 并发：对非存储 I/O 的 `await`（如 `fetch()`）让其他请求运行。一个检查和它的写入可能竞态。
- 生命周期：alarm 可能运行多次；handler 必须幂等。逐出时内存丢失。存储保留到代码删除它：检查用户和租户删除。

## Workers AI 与 AI Gateway（Workers AI and AI Gateway）
Files: *.js, *.mjs, *.cjs, *.ts, *.mts, *.cts
Imports: env.AI, @cf/, workers-ai-provider, gateway.ai.cloudflare.com, AIChatAgent, McpAgent, routeAgentRequest, from "agents, from 'agents
<!-- Sources: https://developers.cloudflare.com/agents/model-context-protocol/protocol/authorization/ https://developers.cloudflare.com/agents/api-reference/routing/ https://developers.cloudflare.com/ai-gateway/configuration/authentication/ -->

- 注入：用户文本、抓取的页面、邮件、文件和工具结果到达模型。来自模型的工具调用是不可信输入。
- 工具：工具以 Worker 的绑定运行，而不是用户的权限。每个工具检查用户和租户。
- MCP：`requiredScopes` 是宣告的，不是强制的；工具检查 scope。`props` 可持有上游令牌：不要返回或记录它们。在 `completeAuthorization()` 之前登录并获得同意。
- Agent：`routeAgentRequest()` 把 `/agents/:agent/:name` 发给该名称的 agent。Worker 必须先认证，且名称必须属于该用户。
- 出站：对来自模型或用户的 URL 的 fetch 可以到达内部主机。Markdown 链接和图像可以发出数据。
- AI Gateway：没有认证（`cf-aig-authorization`）时任何有 URL 的人都能使用它。日志保留提示词。

## Cloudflare Workers 服务（Cloudflare Workers services）
Files: *.js, *.mjs, *.cjs, *.ts, *.mts, *.cts
Imports: MessageBatch, WorkflowEntrypoint, ForwardableEmailMessage, cloudflare:email, @cloudflare/puppeteer, @cloudflare/playwright, Hyperdrive, HYPERDRIVE, @cloudflare/containers
<!-- Sources: https://developers.cloudflare.com/queues/reference/delivery-guarantees/ https://developers.cloudflare.com/email-service/api/route-emails/email-handler/ https://developers.cloudflare.com/hyperdrive/configuration/connect-to-private-database/ -->

- 队列：交付至少一次；持有生产者绑定的任何 Worker 都能发送。消费者验证每条消息、检查 body 中的身份、并且幂等。
- 工作流：实例参数是输入；一个步骤可以再次运行。来自用户的实例 ID 可以到达另一个用户的实例。
- 邮件 Worker：发送者设置 `message.from`、头部和正文。检查 `Authentication-Results`、大小限制、以及对邮件中地址的回复或转发。
- 浏览器渲染：来自用户的 URL 可以到达内部主机。检查 scheme、主机和重定向。
- Hyperdrive：Worker 用存储的凭证到达私有数据库。到它的隧道必须只接纳 Hyperdrive，用 Access 服务令牌。
- 容器：容器不得信任其 Worker 不从自身检查设置的头部身份。

## Cloudflare Workers 运行时（Cloudflare Workers runtime）
Files: *.js, *.mjs, *.cjs, *.ts, *.mts, *.cts
Imports: cloudflare:workers, @cloudflare/workers-types, ExportedHandler, PagesFunction, export const onRequest, export async function onRequest, export function onRequest, c.env., caches.default, ctx.waitUntil, hono/cloudflare-workers
<!-- Sources: https://developers.cloudflare.com/fundamentals/reference/http-headers/ https://developers.cloudflare.com/cloudflare-one/identity/authorization-cookie/validating-json/ https://developers.cloudflare.com/workers/configuration/cloudflare-access/ https://developers.cloudflare.com/turnstile/get-started/server-side-validation/ https://developers.cloudflare.com/workers/best-practices/workers-best-practices/ https://developers.cloudflare.com/workers/runtime-apis/cache/ https://developers.cloudflare.com/workers/runtime-apis/request/ https://developers.cloudflare.com/d1/worker-api/prepared-statements/ https://developers.cloudflare.com/workers/runtime-apis/context/ -->

- 身份：边缘为互联网请求设置 `CF-Connecting-IP`、`CF-IPCountry` 和 `Cf-Access-Jwt-Assertion`。服务绑定、Durable Object stub 或另一个 Worker 可以发送任意值。
- Access：单独的头部或 cookie 什么也证明不了。用团队证书（`/cdn-cgi/access/certs`）验证签名，并检查 `aud` 和 `iss`。`ctx.access` 不跨服务绑定。
- Turnstile：服务器用 secret 调用 siteverify 并检查 `success`、`action` 和 `hostname`。令牌一次性有效。
- 共享状态：一个 isolate 服务多个用户。带请求数据的模块级变量或缓存会泄露给下一个请求。
- 缓存：`cache.put` 以 URL 为键。`cf.cacheKey`、`cacheTtl` 和 `cacheEverything` 把响应共享给所有用户。
- 存储：来自输入的 KV、R2 或 Durable Object 名称需要会话中的租户前缀。D1 的值经过 `bind()`。
- 其他：`fetch()` 带相同头部跟随重定向。`ctx.waitUntil` 的工作在响应之后运行。`passThroughOnException()` 失败开放到源站。

## CI 中的 Cloudflare API（Cloudflare API in CI）
Files: .github/workflows/*.yml, .github/workflows/*.yaml, .gitlab-ci.yml, .gitlab-ci.yaml
Imports: api.cloudflare.com, wrangler-action, CLOUDFLARE_API_TOKEN, CLOUDFLARE_API_KEY, wrangler deploy
<!-- Sources: https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/ https://developers.cloudflare.com/fundamentals/api/get-started/create-token/ https://developers.cloudflare.com/fundamentals/api/get-started/keys/ -->

- 令牌范围：API 令牌只有该任务所需的权限、账户和 zone，带过期和客户端 IP 过滤。Global API Key（`CLOUDFLARE_API_KEY` 配 email）拥有该用户的全部权限。
- 触发：运行来自 fork 或拉取请求代码的任务不得获得令牌。
- 环境：分支或预览部署不得绑定生产资源或路由。
- 日志：`curl -v`、`set -x` 和打印的响应不得显示令牌或秘密值。
