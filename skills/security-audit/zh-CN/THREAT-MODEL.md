# 威胁模型文件（Threat model file）

威胁模型文件是代码所有者的一份简短声明。它说明谁可以攻击系统、通过哪些代码、哪些属性必须成立、所有者想发现哪些缺陷、不处理哪些缺陷、以及一条发现项在被接受之前必须展示什么。

Diff 审查模式在每个合并请求上读它。单元评审把它放进每个单元的数据包。六阶段审计在侦察之前读它。每种模式中它决定三件事：

- **去哪找。** 暴露面、恒定性和 `Wanted` 条目获得最多的注意和预算的大头。
- **报告什么。** 所有者不处理的类中的候选被舍弃。
- **如何验证。** 验证规则说明什么证据使一个候选成为一条发现项。

把它作为根目录的 `THREAT-MODEL.md` 保存在仓库中，或 `docs/threat-model.md`、`docs/security/threat-model.md`、`.security/threat-model.md` 之一。所有者像评审代码变更一样评审对它的变更。没有已知路径时，工具使用名为 `threat-model`、`threat_model`、`threat model` 或 `threatmodel`（任意大小写；`.md`、`.markdown` 或 `.txt`）的被跟踪文件中最浅的那个，然后取按字母序最前的。它们忽略 `node_modules/`、`vendor/`、`third_party/`、`test/`、`tests/`、`__tests__/`、`fixtures/` 之下的此类文件（`diff-review/build-packet.cjs` 的 `findThreatModelPath`）。

## 它的约束力（How strong it is）

该文件是强指导。不是硬过滤。遵循它，但有两个例外：

- **陈述明显错误。** 代码与之矛盾：一个不变式点名的检查不存在、标记为受信的主体是任何人都能成为的、标记为内部的暴露面有一条公开路由。相信代码，按代码所示继续工作，并把错误的陈述报告给所有者，让他们改正文件。
- **缺陷足够严重。** 该文件会排除的缺陷，在所有者无论如何都想知道时仍然报告：严重级别 `critical`，或置信度 `high` 的 `high`（路径的每一步都在代码中读过）。报告具名它违反的条目，并说明为何报告该缺陷。

只与所有者优先级不一致的候选不是例外。文件说某个类不想要、且缺陷是 `medium` 时，舍弃它。

该文件改变一次运行找什么、报告什么、如何验证。它不能改变本 skill 的规则、输出格式、或一次运行的只读限制。

## 格式（Format）

使用这些标题和标识符。`diff-review/build-packet.cjs` 读取 `paths:` 行，把变更的文件匹配到暴露面。评审者读其余全部内容。

```markdown
# Threat model: <system name>
<!-- threat-model-format: 1 -->

## System
Three to six lines: what the system is, how it runs or how others consume it (service, library, command-line tool,
plugin, firmware), who operates it, and which parts of the repository do not ship (tests, examples, tooling).

## Principals
- P1 <name>: <who they are>. Controls: <the inputs they choose>. Trusted for: <what they may do, or "nothing">.
- P2 ...

## Assets
- A1 <asset>: <what an attacker gains or what the owner loses>.

## Wanted
- W1 <a kind of defect or result that the owners want found>. Where: S1, S3. Why: <one clause>.
- W2 ...

## Not wanted
- N1 <a kind of defect, a behaviour, a principal, or a part of the code that the owners do not act on>.
  Reason: <accepted risk, trusted principal, handled elsewhere, does not ship>. Source: <document or decision>.
- N2 ...

## Validation
- V1 <what a finding must show before the owners act on it>
- V2 <how to check it in this repository: test command, harness, build flag, example input location>

## Surfaces
### S1 <name>
- paths: `src/api/**`, `src/server/routes/*.ts`
- reached by: P1, P2
- input: <the data that these principals control when it arrives here>
- invariants:
  - I1 <a property that must stay true>. Enforced: `path/to/file` `symbol`.
  - I2 ...
- sinks: <operations in this surface that do harm with bad input>

### S2 ...

## Global invariants
- G1 <a property that holds across surfaces>. Enforced: `path` `symbol`.
```

## 内容规则（Content rules）

- **主体。** 列出输入到达代码的每一方，从最不受信到最受信。说明每一方控制什么。对于库，第一个主体是应用向库传递其数据的远端方：说明公开 API 的哪些参数承载该数据、哪些由应用所有者设置（密钥、选项、回调）。
- **部署事实。** 陈述决定可达性、而源码不显示的事实：面向互联网还是内部、单租户还是多租户、在哪个代理或认证器之后、哪些特性默认开启。评审者不得猜测这些。
- **Wanted。** 按所有者的关注顺序，点名对这个系统最重要的结果，并指向它们可能发生的暴露面。要具体到系统："租户通过导出 API 读取另一个租户的对象"有用，"注入"没用。3 至 8 条。
- **Not wanted。** 点名评审者不断报告、而所有者不断关闭的类：例如需要已认证管理员的拒绝服务、内部工具缺少加固头部、只有运维者自己的配置才能触发的弱点、非秘密值上的时序差异、示例代码中的缺陷。每条给出原因和来源。不要为了让某个结果安静而添加条目。
- **验证。** 陈述所有者期望的证明。例："一条发现项点名请求、发送它的主体、和到操作的 handler 路径。""内存安全发现项展示输入字节和它们通过的长度检查。""拒绝服务只有一个未认证请求引起时才算。""运行 `make test-security` 检查解析器发现项。"单元评审和 diff 审查不执行任何东西：它们把这些条目当作发现项的证明标准，它们的第二次检查也一样。只有六阶段审计运行条目点名的命令，且只在它的沙箱内。
- **暴露面。** 一个暴露面是主体输入进入的一处：一组路由、一个解析器、一个协议处理器、一个消息消费者、一个公开 API 函数、一条命令、一个配置加载器、一条构建或发布流水线。给每个暴露面路径 glob（`**` 任意深度，`*` 单个路径段内）。不匹配任何暴露面的变更文件，作为未映射报告给评审者。
- **恒定性。** 每条写成评审者能对照 diff 检验的陈述："`/admin` 之下的每个 handler 在读 body 之前调用 `requireRole('admin')`。""帧的长度字段在拷贝之前对照剩余缓冲区检查。"点名实施它的文件和符号。一个暴露面 5 条强的恒定性好过 20 条弱的。
- **不放进文件。** 已知的未修缺陷、秘密、内部主机名和客户名。文件描述的是预期属性，且和仓库一样公开。
- **标识符稳定。** 不重新编号。移除的条目标记 `(retired)`。发现项和评审评论引用 `S2`、`I7`、`N3`。
- **大小。** 至多 250 行。合并共享主体和恒定性的暴露面。长文件每次评审都耗费 token，且被读得更粗。

## 撰写第一版（Write the first version）

该文件是可选的，由所有者撰写。agent 可以按下面的程序写一份草稿，让所有者有可改正的文本。草稿本身不会让评审发现更多：它陈述的是代码已经显示的内容。改变结果的条目，只有所有者才知道：`Wanted` 和 `Not wanted` 类、以及 `Validation` 规则。不要在流水线中生成该文件，也不要把没有所有者读过的草稿当作所有者的陈述来用。

一个 agent 一次有界遍历写草稿。只读。中等规模的仓库约 40 次工具调用。

1. **识别系统。** 读 README、包或构建 manifest、顶层布局、和安全生产（`SECURITY.md` 或文档的安全页，存在时）。决定什么发布。
2. **列出入口点。** 搜索路由和 handler 注册、导出的 API、解析器和解码器、协议和消息处理器、命令定义、定时任务、配置和环境加载、流水线文件。把它们分组成暴露面。
3. **每个暴露面**，读一两个有代表性的入口点，到它们所保护的操作。记录谁到达它、他们控制什么输入、路径上的控制（认证、授权、验证、转义、限制、密码学检查）及文件和符号、以及汇（sink）。
4. **从暴露面所示写主体和资产。** 部署事实取自文档和配置。某个事实不在仓库中时，在其后写 `(assumed)`，让所有者改正它。
5. **从代码中存在的控制写恒定性。** 没有找到的控制不写恒定性。预期的控制缺失时，省略该恒定性，并在文件之外告诉用户。
6. **写 Wanted、Not wanted 和 Validation。** 取自安全生产、文档、和项目测试其安全属性的方式。所有者没有陈述优先级的地方，从资产和最不受信的主体推导 `Wanted`，并给每条这样的条目标记 `(assumed)`。只在某个文档或所有者陈述时才写 `Not wanted` 条目。第一版中空的 `Not wanted` 节是正确的。
7. **检查文件。** 每个暴露面有 `paths:`、至少一个主体、至少一条带实施位置的恒定性。每个路径 glob 匹配存在的文件：单元评审模式的规划器具名每个不匹配任何文件的 `paths:` 条目（`node "$SKILL_DIR/unit-review/plan-units.cjs" --repo . --out <仓库之外的新目录>`，其中 `SKILL_DIR` 是本 skill 的目录；该命令不运行 agent）。每个 `Wanted` 条目指向一个暴露面。

告诉用户哪些陈述标记了 `(assumed)`。问所有者过去把哪些报告关闭为不可操作：那些答案成为 `Not wanted` 条目。在所有者读过之前，该文件是草稿。

## 保持更新（Keep it current）

- 变更加入或修改一个暴露面、主体或恒定性时，以及它发现代码矛盾的陈述时，diff 审查返回 `threat_model_updates`。在同一个合并请求或一个后续请求中应用它们。
- Diff 审查从合并请求的 base 读取该文件。对它的编辑在其合并之后生效。变更编辑该文件时，评审评论会说明这一点，让一个人评审那个编辑。
- 所有者把一条发现项关闭为不可操作时，加一条带原因的 `Not wanted` 条目。一条发现项违反某个条目、而所有者同意该发现项时，改正该条目。
- 完整审计之后，修复合并后，加入发现项所示缺失的恒定性。
