# Diff 审查模式（Diff review mode）

Diff 审查模式检查单个变更（合并请求、拉取请求、分支或未提交的工作）是否引入安全缺陷。它是一个 agent、一次有界遍历、只读。它为流水线而生：必须快速、便宜，并且在安全的变更上保持安静。

它不是完整审计。它不对仓库做任何覆盖声明，不执行代码，也不写任何完整审计文件。同一设计的完整审计是单元评审模式（[UNIT-REVIEW.md](UNIT-REVIEW.md)）：它使用相同的评审者规则、发现项契约和威胁模型，它的基线告诉本模式哪些缺陷是已知的。

## 组成部分（Parts）

| 文件 | 用途 |
|------|---------|
| `diff-review/build-packet.cjs` | 从仓库、基线和 head 构建审查数据包。无依赖。只通过 git 读取。 |
| `diff-review/instructions.md` | 评审者的规则、方法、严重级别标准和输出契约。数据包以它开头，`prompt-parts.md` 的各部分就位。宿主评审者把 `## Output` 之前的部分用作 `build-packet.cjs` `hostMethod` 给出的内容（见"嵌入既有评审者"）。 |
| `diff-review/instructions.host.md` | 生成文件：占位符全部填充后的 `instructions.md`，供直接读取单文件的宿主使用（见"嵌入既有评审者"）。 |
| `diff-review/gate.cjs` | 检查评审者的输出，写报告，设置流水线状态。无依赖。 |
| `diff-review/review-schema.json` | 评审者输出的 JSON schema，供能强制执行 schema 的 agent 平台使用。 |
| `diff-review/verify.md` | 阻断性发现项可选第二次检查的指令。门禁把它们放在检查者提示词的开头。 |
| [THREAT-MODEL.md](THREAT-MODEL.md) | 受审仓库中威胁模型文件的格式，以及如何写第一版。 |
| `diff-review/examples/` | 可复制的流水线定义。`unit-review/examples/` 存放写基线的那次审计的定义。 |

## 步骤（Steps）

在持有 head 提交和回溯到合并基点（merge base）历史的检出根目录下运行这些命令。命令使用三个变量：

- `SKILL_DIR` 是本 skill 的目录（持有本文件的目录）。用固定版本的副本或目标分支上的副本，不用变更 head 上的副本。
- `TARGET_REF` 是变更要合并进去的分支或提交，例如 `origin/main`。构建器从 `TARGET_REF` 与 head 的合并基点评审变更。
- `OUT` 是存放审查文件的目录。构建器和门禁会在输出文件所在目录不存在时创建它。在流水线中它可以是作业目录（`OUT=.`），让作业把文件留作工件：head 是提交时，数据包构建器通过 git 读取变更，所以这些文件不属于被评审的变更。用 `--head WORKTREE` 时，使用检出之外的目录：git 未跟踪也未忽略的文件属于变更的一部分。

1. **构建数据包。**

   ```bash
   node "$SKILL_DIR/diff-review/build-packet.cjs" --base "$TARGET_REF" --head HEAD \
     --out "$OUT/review-packet.md" --meta "$OUT/review-meta.json"
   ```

   退出状态 0 时构建器打印一行说明数据包内容：变更文件数、diff 在数据包中的文件数、数据包未包含的变更行、威胁模型文件，以及有基线时的已知发现项。退出状态 10 表示变更中没有可评审的内容（只有文档、测试、锁文件、生成或二进制文件）。让流水线通过并停止。退出状态 2 是用法、git 或文件错误：让作业失败。

   未提交的工作用 `--head WORKTREE`：数据包随后持有工作树相对基线的变更，包括 git 尚未跟踪也未忽略的文件。其他选项：`--repo <dir>` 用于不是当前目录的检出，`--baseline <file>` 用于上次单元评审的发现项（`已知发现项`），`--threat-model <path>` 用于不在标准路径的文件，`--max-diff-bytes <n>` 和 `--context <n>` 用于 diff 及其上下文的大小（按模型的上下文设置 `--max-diff-bytes`；见下文"Diff 预算"），`--budget <n>` 用于评审者的工具调用预算，`--instructions <file>` 用于其他评审者指令，`--no-line-numbers`，以及直接比较基线和 head 的 `--no-merge-base`。是符号链接的变更文件显示为其链接文本并附注 `not followed`，构建器绝不为链接停止；`--accept-symlinks` 只允许本地 `--head WORKTREE` 运行在用户同意时读取是链接的威胁模型文件。CI 不设置它。`--skip-symlinks` 与单元评审中的相同命令一样被接受，不读取任何链接。没有 `--base` 时，构建器从 GitLab CI 或 GitHub Actions 的变量取合并请求的目标，然后取 `origin/HEAD`。`--help` 给出默认值。

2. **运行评审者。** 把 `$OUT/review-packet.md` 作为完整提示词给一个 agent。给该 agent 在检出上的文件读取、文件搜索和内容搜索工具，别的一律不给：无 shell、无写入、无网络、无其他 skill。把它的最终回复保存为 `$OUT/review-output.txt`。门禁读取 JSON 对象、包含它的文本、或 agent 命令行的 JSON 或流式 JSON 输出。

3. **运行门禁。**

   ```bash
   node "$SKILL_DIR/diff-review/gate.cjs" --input "$OUT/review-output.txt" --meta "$OUT/review-meta.json" --repo . \
     --markdown "$OUT/review-comment.md" --sarif "$OUT/review.sarif" --json "$OUT/review-result.json"
   ```

   每个报告选项都是可选的。`--codequality <file>` 写 GitLab Code Quality 报告（流水线示例使用名称 `gl-code-quality-report.json`），`--github-annotations` 打印工作流注解。`--help` 列出所有选项。

   退出状态 0：通过。1：至少一条阻断性发现项。2：评审者输出缺失或畸形，或文件参数不可读写；把它当作"评审未运行"，绝不当作"无发现项"。退出状态 2 时门禁只写评论，说明评审未完成。它不写 SARIF、Code Quality 或 JSON 文件，并删除那些路径上先前运行的文件。退出状态 3 只在下面可选第二次检查的选项下出现。4：没有发现项阻断，但数据包没有包含受审文件的所有变更行（见下文"Diff 预算"）。当作失败处理：评审只覆盖了变更的一部分。

4. **发布。** 把 `review-comment.md` 发到合并请求上。平台支持时上传 SARIF 或 Code Quality 报告。流水线示例为每次运行发一条新评论，不更改先前运行的评论。

当 agent 在自己的会话内运行本模式（用户要求评审一个 diff、分支或合并请求）时，agent 用仓库之外的新目录作为 `OUT`。它做第 1 步，然后自己作为评审者用只读工具跟随数据包，把 JSON 回复写入 `$OUT/review-output.txt`，再做第 3 步。它向用户报告门禁结果和评论文本。它不为评审启动子 agent。第二次检查（用户要求，或"可选的第二次检查"的第一次门禁运行给出退出状态 3）时，它以门禁的提示词为完整提示词启动一个只读子 agent，把回复写入裁定文件，再运行一次门禁。写了发现项的 agent 不写裁定：无法启动子 agent 时，它报告第一次门禁运行的结果并说明第二次检查未做。

## 威胁模型（The threat model）

仓库存在威胁模型文件时，数据包持有它。该文件陈述主体、各暴露面及其不变式、所有者想发现的缺陷、他们不处理的缺陷、以及一条发现项必须展示什么。评审者把它当作强指导：它决定评审者先看哪里、丢弃哪些候选、以及如何验证候选。两个例外适用：代码反驳的陈述，以及足够严重的缺陷（`critical`，或置信度 `high` 的 `high`）。两种情况下输出都点名该条目。[THREAT-MODEL.md](THREAT-MODEL.md) 给出格式和规则。

数据包构建器从变更的基线读取该文件。合并请求中对威胁模型的编辑在合并之后才生效，所以变更不能关掉自己的评审。文件只在 head 存在时，它是变更数据的一部分：评审者用它理解系统，不因它丢弃候选。

没有威胁模型时评审照常运行。评审者陈述它假设的攻击者。预期会有更多所有者不处理的发现项。

文件由所有者编写。不要让流水线生成它：生成的文件陈述的是代码已经显示的东西，只会让数据包更大，不会改变评审者的发现。改变结果的是只有所有者知道的条目：`Wanted` 和 `Not wanted` 类别以及 `Validation` 规则。

agent 可以为所有者修正而写草稿（[THREAT-MODEL.md](THREAT-MODEL.md)，`Write the first version`）。数据包像展示每个威胁模型文件一样展示草稿：构建器无法知道文本是谁写的。当所有者读过草稿、修正了 `Wanted`、`Not wanted` 和 `Validation` 条目并移除每个 `(assumed)` 标记后，草稿才成为所有者的指导。在那之前，用 `--fail-on never` 运行门禁。

## 配套攻击类与框架默认值（Companion classes and framework defaults）

普通攻击类之后，数据包按单元数据包的规则和上限（UNIT-REVIEW.md，"Companion sections"）持有变更文件在 head 选定的配套节和框架默认值。meta 文件列出它们（`companions`、`frameworks`）。没有信号的变更两节都没有。

数据包还获得变更文件选定的组织上下文文件的节，最多 2 KB（SKILL.md，"Use the organisation context file"）。构建器像读威胁模型一样从变更的基线读 `.security-audit/context.md`，所以变更不能改写自己的指导；`--org-context <file>` 提供仓库之外的文件替代。meta 文件记录该文件、其哈希和节（`org_context`）。

## 已知发现项（Known findings）

有 `--baseline <file>` 时，数据包列出上次单元评审在变更文件中的发现项。评审者不再报告这样的缺陷。它在回复的 `known` 列表中点名 id，门禁绝不因它阻断。变更引入的缺陷仍会被报告，变更加重的已知缺陷也是。[UNIT-REVIEW.md](UNIT-REVIEW.md) 说明如何生成和保持基线。没有基线时评审以相同方式运行，可以报告变更之前就存在的缺陷。审计没读过的文件（审计范围外的文件，或失败单元的文件）也一样：评论会说明变更编辑的文件中有多少个这样的文件。

## 评审者设置（Reviewer settings）

- **模型。** 用流水线时间和成本限制允许的最强模型。一遍发现引入缺陷的比例随模型变化很大。
- **推理力度。** skill 不设置。保持模型默认。较低的力度让评审更短，某些模型发现的同样多，另一些模型会失去很大一部分发现项。只在你测量过发现项保持不变的模型上降低。
- **一遍。** 不要为找更多而加第二遍评审。用下面的可选第二次检查来移除错误的阻断。

## 可选的第二次检查（Optional second check）

第二次检查移除错误的阻断。第二个只读 agent 对照代码读每条阻断性发现项，对其返回 `confirmed`、`refuted` 或 `unclear`。该检查是两次带相同输入和相同策略选项的门禁运行，中间夹一个 agent 会话。它替代第 3 步：

1. **运行门禁，第一步。** 在第 3 步的命令上加两个选项。这里的命令在 `medium` 上阻断：那是该检查所服务的策略（见本节末尾）。

   ```bash
   node "$SKILL_DIR/diff-review/gate.cjs" --input "$OUT/review-output.txt" --meta "$OUT/review-meta.json" --repo . \
     --fail-on medium --markdown "$OUT/review-comment.md" --sarif "$OUT/review.sarif" --json "$OUT/review-result.json" \
     --check-packet "$OUT/review-check.md" --packet "$OUT/review-packet.md"
   ```

   退出状态 0、1、2 和 4 与第 3 步相同，结果是最终的。退出状态 3：发现项阻断，且没有任何一条的置信度是 `high`。每当有发现项阻断时门禁把检查者的提示词写入 `$OUT/review-check.md`，所以退出状态 1 时该文件也在。只有退出状态 3 才需要检查者。提示词持有 `diff-review/verify.md` 的文本、阻断性发现项、威胁模型和变更。本次运行的报告把每条发现项显示为阻断。

2. **运行检查者。** 只针对退出状态 3。把 `$OUT/review-check.md` 作为完整提示词给一个 agent，配评审者的工具和限制。把它的最终回复保存为 `$OUT/review-verdicts.txt`。

3. **运行门禁，第二步。** 用 `--verdicts` 替代第一步的两个选项：

   ```bash
   node "$SKILL_DIR/diff-review/gate.cjs" --input "$OUT/review-output.txt" --meta "$OUT/review-meta.json" --repo . \
     --fail-on medium --markdown "$OUT/review-comment.md" --sarif "$OUT/review.sarif" --json "$OUT/review-result.json" \
     --verdicts "$OUT/review-verdicts.txt"
   ```

   只有当检查者确认它且没有把它评级低于 `--fail-on` 时，发现项才阻断。退出状态是 0、1、2 或 4，报告替换第一步的报告。

检查的规则：

- 它只能移除阻断。它不发现新缺陷，没有任何裁定能让策略不阻断的发现项阻断。
- 检查者未确认的发现项留在评论和报告中，附裁定和理由。检查者也是模型：人可以读理由再做决定。
- 它失败即关闭。检查者回复缺失或畸形时，每条发现项按评审者报告的阻断，评论会说明。没有裁定的发现项阻断。
- 带置信度 `high` 阻断性发现项的变更不做检查、保持阻断。检查者很少反驳这样的发现项，所以不为它花费会话。
- [流水线安全](#pipeline-safety)的规则对检查者和评审者一样适用：只读工具、模型凭证和别无其他、以及来自固定版本 skill 的 `verify.md`。

在门禁以 `medium` 阻断时使用该检查（`--fail-on medium`）。在不是本 skill 开发所用的变更上的实测中，它移除了约五分之一到四分之一的错误阻断和约十分之一的正确阻断。不要在 `--fail-on high` 时使用：那里不用检查错误阻断本来就少，而检查者会把一部分正确发现项评级低于 `high`，损失约四分之一的正确阻断。该检查不发现评审者评级低于策略的缺陷。该会话只对一部分变更运行，但它读每条路径的每一步：在默认推理力度下，一次检查耗时约为低推理力度一次评审的两倍。低推理力度的检查者耗时与那次评审差不多，移除的正确阻断也多一些。

`--check-instructions <file>` 使用 `verify.md` 之外的其他指令。`diff-review/examples/` 中的两个流水线定义在其变量 `SECOND_CHECK` 为 `on` 时运行这些步骤。随之把它们的变量 `FAIL_ON` 设为 `medium`。

## 门禁策略（Gate policy）

| 选项 | 取值 | 默认 | 效果 |
|--------|--------|---------|--------|
| `--fail-on` | `critical`、`high`、`medium`、`low`、`never` | `high` | 触发阻断的最低严重级别 |
| `--min-confidence` | `high`、`medium`、`low` | `medium` | 触发阻断的最低置信度 |
| `--scope` | `any`、`file`、`hunk` | `any` | 阻断性发现项必须位于何处：任意位置、变更文件中、或变更行上 |
| `--show-low` | `high`、`medium`、`low` | `high` | `low` 发现项出现在评论和报告中的最低置信度 |

低于策略的发现项仍在评论和报告中。它不改变退出状态。例外是低于 `--show-low` 的 `low` 发现项：评论只给数量，`--json` 结果把它放在 `hidden` 下。门禁决定使用全部发现项。评论和报告显示最严重的那些（最多 30 条），评论给出其余的数量。

文件在 head 不存在、或行号超出文件末尾的发现项绝不阻断：没有其他发现项阻断时退出状态为 0，评论标题是"no blocking findings"。评论标记该发现项并在发现项下方附注，`--json` 结果持有它。SARIF 报告、Code Quality 报告和注解把每条发现项绑定到行，所以不含它。门禁仍写那些文件，它们可以为空。读一下该发现项：评审者看到了缺陷但给错了位置。

SARIF 级别：`critical` 和 `high` 为 `error`，`medium` 为 `warning`，`low` 为 `note`。Code Quality 标度没有同名级别：`critical` 变为 `blocker`，`high` 变为 `critical`，`medium` 变为 `major`，`low` 变为 `minor`。

新仓库先用 `--fail-on never` 跑一周，读评论，为所有者关闭的类别写 `Not wanted` 条目，然后切换到 `high`。

### Diff 预算（Diff budget）

数据包以最多 `--max-diff-bytes`（默认 160000）持有受审文件的 diff。全部放得下时，数据包全持有。放不下时，最小的 diff 先进，一个文件最多占预算的一半，放不下的 hunk 留在外面而放得下的后续 hunk 会进去。数据包的文件列表点名它未持有的每个变更范围，让评审者可以用工具读取。meta 文件为每个文件记录这些行（`missing_lines`、`missing`）并给出总量（`coverage`）。

不在数据包中的变更行是评审可能遗漏的行。所以门禁不让这样的评审通过：没有发现项阻断时给出退出状态 4，评论标题是"incomplete"，评论点名文件和行。`--json` 结果把它们放在 `summary.coverage` 下。有发现项阻断时退出状态不变，标题追加"review incomplete"。`--allow-partial` 用退出状态 0 替代 4，供接受部分变更评审的流水线使用；评论仍点名那些行。

按模型的上下文设置 `--max-diff-bytes`，并为威胁模型、指令和评审者要读的文件留出空间：约三分之一上下文是个好起点（一个 token 约合 3.5 字节 diff）。比这更大的变更最好拆成多个合并请求。

## 流水线安全（Pipeline safety）

受审的变更是不受信任的输入，检出中的每个文件也是。

- 评审者拿到只读工具。它没有 shell 也没有网络，所以变更中的文字无法驱使它行动。
- 只给评审者作业模型凭证，别的一律不给。不要向该作业暴露部署密钥、注册表令牌或仓库写令牌。从读取 `review-comment.md` 作为数据的单独步骤或作业发评论。
- `build-packet.cjs`、`gate.cjs`、`instructions.md` 和 `verify.md` 取自目标分支或固定版本的 skill 副本，不是变更的 head。
- 对来自 fork 的变更，只在平台对 fork 流水线保留密钥的地方运行作业，或在其维护者批准运行之后。两个示例只为仓库自身的分支运行评审。在 GitLab 上，合并请求的流水线文件定义其流水线的作业：为来自 fork 的合并请求在父项目启动流水线之前，先读该文件的变更。
- 门禁在写报告前对评审者和检查者的文本做转义和限制。评审者的畸形回复以退出状态 2 失败关闭。
- 设置作业超时。未完成的评审是失败的作业，不是通过。
- agent 命令失败时，给门禁空的评审者输出并照常运行。门禁随后写明评审未完成的评论，并给出退出状态 2。示例就是这么做的。

## 嵌入既有评审者（Inside an existing reviewer）

已经有自己的 agent、变更格式和评论格式的合并请求评审者，可以把本方法作为它的评审者之一运行，不经过构建器和门禁。

- 以固定提交版本引入（vendor）本 skill 的 `LICENSE` 和方法。方法是 `node -e 'process.stdout.write(require("<skill>/diff-review/build-packet.cjs").hostMethod())'` 的输出：`diff-review/instructions.md` 在标题 `## Output` 之前的文本，`prompt-parts.md` 的共享部分就位。宿主渲染提示词时校验它们的哈希，通过对宿主的受审变更来更新它们，而不是在评审时更新。
- 也给评审者攻击类：同一固定提交下 `node -e 'process.stdout.write(require("<skill>/attack-classes.cjs").reviewerSection())'` 的输出，置于方法之后。方法会引用它们。要同时给配套节，把 head 的变更文件作为 `[{ path, text }]` 传给 `attack-classes.cjs` 的 `companionSection(files, undefined, "change")` 和 `framework-defaults.cjs` 的 `frameworkSection(files, undefined, "change")`，并把它们的 `text` 加在攻击类之后。
- 把方法用作评审者的指令：规则、什么算数、威胁模型、方法、先前的发现项和严重级别。它不点名任何输出格式。把 `{{BUDGET}}` 替换为宿主允许的工具调用数。
- 以宿主自己的格式给评审者变更，以及从变更基线来的威胁模型，像构建器那样。告诉它：宿主的变更数据取代 `=== CHANGE DATA ===` 之后的那一节，宿主的先前发现项列表取代"已知发现项"。
- 保持评审者只读，如同"流水线安全"。
- 把方法点名的字段映射到宿主的输出：每条发现项的严重级别、置信度、文件、行、攻击者、路径、缺失控制、影响和修复；`notes`；`known`；`threat_model_updates`；`threat_model_conflict`。把 `critical` 以及置信度 `medium` 以上的 `high` 映射到宿主的阻断级别。
- 宿主自己决定评审者未完成时怎么办。构建器的 diff 预算和门禁的退出状态 4 不适用：宿主自己的变更格式决定评审者看到什么、用什么工具读什么。

`diff-review/host-contract.test.cjs` 保持这一拆分有效：`## Output` 是最后一节，它之前的方法不点名输出格式，只给宿主留下 `{{BUDGET}}`。

直接读取单个指令文件的宿主读 `diff-review/instructions.host.md`：`instructions.md` 的全部内容，`prompt-parts.md` 的各部分、数据标记和 40 次工具调用的预算就位。该文件由 `node diff-review/build-packet.cjs --write-host-instructions` 生成，所以只编辑 `instructions.md` 和 `prompt-parts.md`：当该文件与它们给出的内容不同或持有 `{{` 占位符时，`host-contract.test.cjs` 失败。

## 局限（Limits）

- 一遍发现重复多遍或完整审计所发现的一部分。一遍不是变更安全的证明。
- 评审者看到 diff 和它用工具预算读到的东西。需要系统远处知识的缺陷，只有威胁模型陈述了该不变式时才会被发现。
- 超出数据包预算的 diff 被截断，门禁以退出状态 4 让评审失败（见"Diff 预算"）。
- 构建器按路径决定不展示哪些文件。数据包列出这样的文件、理由和不带它的 diff，变更手工编辑该文件时也一样：
  - 第三方引入（vendored）：任意深度的 `vendor`、`vendors`、`node_modules`、`third_party`、`third-party`、`thirdparty` 或 `bower_components` 目录，以及顶层的 `external/`；
  - 生成或压缩：`*.min.js`、`*.min.css`、`*.map`、`*.pb.go`、`*_pb2.py`、`*.pb.cc`、`*.pb.h`、`*.generated.*`、`*.g.dart`、`*.snap`，以及 `dist`、`generated`、`__generated__`、`__snapshots__` 或 `.yarn` 目录；
  - 锁文件、翻译文件和二进制文件（按扩展名或内容）。

  用其他名字的目录（例如 `deps`、`lib`、`contrib`）会被评审。测试和文档只列出、不带 diff。重命名从受审路径移入这些路径的文件仍被评审，反向移动的文件也是。引导流水线或 agent 的文件（例如 `.github/`、`.gitlab-ci.yml`、`AGENTS.md`、`requirements*.txt`）即使看起来像文档也被评审。`.github/` 下的 issue 模板或拉取请求模板是文档。
- 超过 60,000 字节的威胁模型被缩短：变更未触及的每个暴露面只显示其标题和 `paths:` 条目，其余节保持完整。仍然太长的文件被截断，截断点之后的暴露面不被使用。给每个暴露面 `paths:` 条目，大文件才能保持可用。
- 评审者不执行代码。发现项是带路径的源码主张，不是复现的结果。
