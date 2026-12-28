# 供应链与发布猎捕（Supply Chain and Release Hunting）
Signals: pull_request_target\b, GITHUB_TOKEN\b, actions/checkout\b, secrets\.\w, npm (install|ci|publish)\b, pip install\b, curl [^\n|]*\|\s*(ba)?sh\b, postinstall\b, cosign\b, sigstore\b, goreleaser\b
Path signals: (^|/)(\.github/workflows/|\.gitlab-ci|\.circleci/|\.buildkite/), (^|/)(Jenkinsfile|package\.json|go\.mod|Cargo\.toml|pyproject\.toml|Gemfile|pom\.xml|build\.gradle(\.kts)?|\.npmrc|\.goreleaser\.ya?ml)$

#### 何时使用本文件（When to use this file）

当目标解析依赖、基于不可信贡献构建、运行 CI、创建发布工件、签名或晋升构建、加载插件或更新已部署软件时，使用本文件。该领域覆盖从源码和依赖到用户所运行工件之间的信任交接。本地二进制加载器内部的缺陷用 `MEMORY-SAFETY-AND-BINARY.md`，运行时工作负载权限用 `CLOUD-AND-DEPLOYMENT.md`。

大型目标可拆分为依赖解析、CI 隔离、工件溯源（provenance）、发布授权、更新器/插件信任。

## 核心纪律（Core discipline，包含进该领域每个 agent 的提示词）

```
- A mutable or known-vulnerable dependency is not a finding by itself. Show who can influence resolution, which build consumes it, and what execution or release boundary follows.
- Follow integrity across every handoff: source identity, resolved inputs, build worker, artifact identity, test result, signature/attestation, promotion, and update consumer.
- CI configuration is authorization code. Establish which event triggered a workflow, whose code runs, which secrets and tokens exist, and what it may publish or mutate.
- A checksum fetched from the same untrusted location as the artifact does not establish independent integrity. Identify the trusted root and failure behavior.
- Use `confirmed` for in-repo control-flow failures with bounded local validation. Use `needs_validation` for branch protection, hosted-runner, registry, signing-service, or production promotion facts that are not observable.
```

## 依赖与构建输入攻击类（Dependency and build-input attack classes）(subagent_type: `general`)
Signals: dependencies, devdependencies, lockfile, registry, npmrc, install

**依赖源与命名空间混淆（Dependency source and namespace confusion）**
解析器配置可能选择非预期的公共/私有命名空间、后备注册表、镜像、仓库或源 URL。审查包名、源优先级、锁文件与校验和的使用、备用构建文件、平台特定解析，以及首次安装与更新时的行为差异。

**可变且未绑定的构建输入（Mutable and unbound build inputs）**
构建消费分支、tag、未验证的 submodule、下载的工具、生成资产、远程 include、浮动的 CI action，或内容可以在未经源码评审的情况下变化的容器 tag。要求存在更低信任的写入者和一条进入可信构建输出的路径；可复现性本身不证明真实性。

**生成源与代码生成溯源缺口（Generated-source and codegen provenance gaps）**
schema、vendored 归档、生成的客户端、本地化、文档示例或二进制 blob 产出可执行或随产品发布的内容，却不受与源码相同的评审和完整性门禁约束。把本地重新生成与提交的输出做对比，并验证谁控制输入和生成器。

**构建上下文夹带（Build-context inclusion）**
秘密、本地配置、仓库元数据、测试夹具或开发者工件因为构建上下文和忽略规则超出预期发布输入而进入包或镜像。确认产生的工件确实暴露了真实凭证、私有数据或特权配置。

## CI 与自动化攻击类（CI and automation attack classes）(subagent_type: `general`)
Signals: workflow, pull_request_target, github_token, runs_on, artifact

**特权工作流中的不可信代码（Untrusted code in a privileged workflow）**
pull request、issue 评论、fork、依赖更新或外部事件让贡献者控制的代码接触到受保护的秘密、写令牌、部署权限或可信 runner。比较触发类型、checkout 的 ref、审批门、环境保护和权限收窄。不要假设源码中没有的仓库托管默认值。

**工作流命令与表达式混淆（Workflow command and expression confusion）**
攻击者可控的分支名、提交信息、issue 字段、工件名、矩阵值或生成输出未经规范化校验就进入 shell 命令、模板表达式、路径或特权工作流输入。

**缓存、工件与工作区信任混用（Cache, artifact, and workspace trust mixing）**
更低信任的作业可以填充缓存、工件、共享工作区或输出，随后被更高信任的作业恢复、执行或发布。审查缓存键与命名空间、工件生产者身份、摘要绑定、保留策略，以及晋升是否按可变名重新解析。

**自动化身份越权（Automation identity overreach）**
CI 作业获得超出所需操作、仓库、环境或时限的权限，且不可信的作业输入可以选择受影响的资源。仅缺失最小权限属于加固；要求存在可达的特权动作。

## 发布与更新攻击类（Release and update attack classes）(subagent_type: `general`)
Signals: release, publish, cosign, sigstore, provenance

**构建到晋升的调包（Build-to-promotion substitution）**
测试、评审、签名和发布引用的是可变的 tag、文件名、通道或工件 ID，而不是同一个不可变摘要。检查构建与发布之间的每次复制、重打包、架构合并和溯源步骤。

**发布授权与签名策略缺口（Release authorization and signing-policy gaps）**
发布或签名被来自错误的工作流、仓库、分支、环境、密钥角色或阈值的产物接受。审查 attestation 内部的身份声明，并验证消费方确实校验它们，而不只是一个有效签名。轮换、过期和吊销在策略要求处必须 fail closed。

**更新元数据与回滚混淆（Update metadata and rollback confusion）**
更新器认证了载荷字节，却没有认证版本、产品、平台、通道、目标路径、有效期或回滚状态，或者它接受了来自不同授权事务的元数据和载荷。验证原子安装与恢复行为。没有策略绑定的签名 API 调用是不完整的。

**插件与扩展信任扩张（Plugin and extension trust expansion）**
扩展包获得超出其声明范围的宿主权限，更低信任的发布者可以顶替其他发布者的身份，或安装/更新钩子在真实性与能力检查之前运行。用户有意安装任意同用户插件不构成权限边界。

## 更多攻击类（More attack classes）(subagent_type: `general`)

**流水线到云联合的声明绑定（Pipeline-to-cloud federation claim binding）**
Signals: oidc, id_token, federat, audience, workload_identity
查看接受流水线身份令牌的云信任策略，以及请求这些令牌的工作流。条件必须匹配确切的 issuer、audience、仓库、ref 或受保护环境，以及调用方工作流。任何通配符 subject 都不得放行 pull-request、fork、未保护分支或外来可复用工作流的作业。

**仍被信任的已释放名称（Released name still trusted）**
Signals: bucket, scope, organization, domain, rename
查看源码、客户端和安装脚本引用的存储名、仓库与组织路径、包 scope、租户名和重定向或 webhook 主机。每个都必须现在仍被拥有，并以摘要或所有权令牌固定；名称被改名或释放之前必须移除引用。

**公开包中的 source map 与构建元数据（Source maps and build metadata in public bundles）**
Signals: sourcemap, source_map, devtool, bundle, webpack
查看生产构建配置和发布的资产清单。Source map、内嵌源码内容、绝对路径、内部主机名和环境值必须从公开包中剥离，或上传到私有存储，静态托管必须拒绝 map 文件。

**固件更新验证范围与顺序（Firmware update verification scope and order）**
Signals: firmware, update, ota, manifest, delta
固件更新器与恢复安装器代码：一份经过认证的 manifest 必须绑定每个嵌套组件、增量基线、目标型号和安全版本；验证必须在任何解压、写 flash 或激活之前完成；USB、串口和恢复通道必须执行同样的检查并 fail closed。

**Runner 命令与环境文件（Runner command and environment files）**
Signals: github_env, github_output, github_path, add_mask, runner
向 runner 环境、输出或路径文件写入，或打印 runner 命令的工作流步骤：来自事件字段、工件或更低信任作业的值必须不含换行和分隔符，或用随机分隔符写入。特权和可复用工作流必须对继承值执行同样的检查。

**插件授予的生命周期（Plugin grant lifetime）**
Signals: plugin, grant, permission, reload, disable
插件的禁用、重载、更新和权限变更 handler：在旧授予下发出的回调、句柄和宿主对象必须失效，每个宿主 API 调用必须在 sink 处检查插件当前的授予，且不得超出声明权限做通配匹配。

**工作流环境与输出文件注入（Workflow environment and output file injection）**
Signals: github_env, github_output, github_state, workflow, step
查看每个向作业的环境、输出、搜索路径或状态文件写入的工作流步骤。来自事件字段、工件或更低信任作业的值必须被校验为固定名称下的单行，使它不能为后续步骤定义其他变量或输出。

**安装时的锁文件强制（Lockfile enforcement at install）**
Signals: lockfile, frozen, npm, pip, install
查看 CI、容器和发布构建中的每条依赖安装命令，以及树中的每个锁文件。安装必须针对该构建目标的唯一锁文件以 frozen 模式运行，并在 manifest 与锁不一致时失败；任何构建步骤不得重新生成或绕过锁。

**Attestation 与溯源 subject 绑定（Attestation and provenance subject binding）**
Signals: attestation, provenance, slsa, sbom, digest
查看每个读取 attestation、provenance 声明或组件清单的门禁。它必须验证签名、把 subject 摘要与手中的确切工件匹配、检查谓词类型、builder、来源和必需材料，并拒绝缺失、过期或重放的声明。

**层与打包调试输出中残留的秘密（Secrets retained in layers and packaged debug output）**
Signals: dockerfile, arg, layer, secret, debug
查看镜像构建文件与打包步骤中作为构建参数传入的秘密、在后续层中复制又删除的文件、整阶段复制，以及随包发布的 source map 或调试包。秘密必须经构建时挂载进入，工件必须从显式包含清单组装。

**版本与别名比较规则（Version and alias comparison rules）**
Signals: semver, version, advisory, purl, compare
查看为允许、拒绝或更新决策而比较版本、评估范围或连接公告与包标识的代码。它必须应用该包自身生态系统的比较规则和规范名称形式，包括预发布、epoch、revision 和本地版本形式，并保持不同的别名互不混淆。

**形近包名与安装钩子（Look-alike package names and install hooks）**
Signals: postinstall, preinstall, install, package, dependency
查看每个新增或改名的依赖、扩展和构建插件。其名称和发布者必须与预期项目精确匹配，而不是近似拼写、分隔符变化或去 scope 的副本；持有凭证的 worker 上的安装不得运行未经评审的包的生命周期钩子。

**与受审源码不一致的发布内容（Release contents that differ from reviewed source）**
Signals: tarball, fixture, base64, b64, blob, obfuscat, sdist, maintainer
把发布归档与打 tag 的树并排查看，并检查构建、安装和测试脚本。每个发布文件必须与打 tag 的源码或其可复现构建一致；任何构建或安装步骤不得运行它从测试夹具、二进制 blob 或编码字符串中解出或解码的内容，也不得运行未按摘要固定就抓取的脚本；受审源码无法解释的新钩子、混淆代码或发布变更是发现项。

**锁文件之外受影响的组件（Affected components outside the lockfile）**
Signals: vendor, bundled, third_party, base_image
越过锁文件，查看 vendored 树、捆绑或复制的库、基础镜像包和插件中是否有已发布安全公告的组件。对每个组件，计入厂商 backport 的已解析版本必须处于受影响范围之外，或受影响的函数在发布工件中从不可信输入不可达。

**插件更新、降级与移除生命周期（Plugin update, downgrade, and removal lifecycle）**
Signals: plugin, update, downgrade, uninstall, capabilit
查看插件的更新、降级、禁用和卸载路径。声明新能力的更新必须要求新的授予，更旧或已吊销的版本必须被拒绝，移除必须删除该插件的授予、注册的钩子和存储的凭证。

## 通用手法（Universal moves，适用于以上各类）

- 从发布的摘要或已安装的更新向后回溯到每个源、生成输入、凭证、worker、缓存、测试结果和授权决策。
- 并排比较不可信与受保护的工作流事件。标出它们之间每个被持久化的通道跨越，并要求不可变身份加上生产者信任。
- 审查密钥吊销、下载失败、attestation 缺失、部分平台发布、回滚和注册表故障路径。失败策略是发布完整性的一部分。

## 验证规则（Validation rules，报告本领域任何发现项之前必须执行）

1. 具名更低信任的行为者、可控的源/缓存/工件/元数据、消费它们的可信作业或更新器，以及导致的未授权发布、代码纳入、秘密泄露或特权执行。
2. 在断裂的交接处证明工件身份。不同的可变名或未绑定的摘要必须触达真实的消费者。
3. 在锁定版本上验证包管理器、仓库托管、注册表和签名的内置默认值。未知的托管侧控制用 `needs_validation`。
4. 本地验证保持有界：使用无害的夹具仓库、虚构凭证标记、本地注册表/配置和非生产工件命名空间。不要发布或更改真实发布。
5. 只有具备完整的源码可见交接和有意义的结果才返回 `confirmed`。返回 `needs_validation` 时给出所有者必须观察的确切分支、runner、注册表、签名或部署事实。
