# 单元评审模式（Unit review mode）

单元评审模式是本 skill 默认的完整审计。它把一个仓库（或其一部分）当作一组小型审查来做。一个脚本把文件划分为单元。一个评审者完整读取每个单元并返回其发现项。第二个脚本把结果合并为一份报告和一份基线。评审者、发现项契约和威胁模型与 diff 审查模式相同。

两种模式成对工作：

- 单元评审读取现有代码。它写一份基线：每个已评审文件的内容 id 和发现项。
- Diff 审查读取每个变更。有基线时，对变更文件中审计已列出的缺陷不再重复报告。
- 下一次单元评审只读取基线之后文件发生变化的单元。仍然存在的发现项保持其 id。

它不执行代码，也不写六阶段审计的任何文件。之后可以带范围使用六阶段审计（`SKILL.md`），用于所有者需要在沙箱中复现发现项、或需要覆盖台账的代码部分。

## 快速开始（Quick start）

按此顺序执行这些步骤。每条命令都会打印下一步（`next:`）。跳过的步骤就是审计的一个缺口：在报告中说明。

1. **Skill 的副本。** 每个步骤使用同一份完整 skill 目录的副本。不要混用两个版本的文件：数据包来自另一版本时，合并脚本会报告这一点。当 skill 目录是符号链接或可能变化的 git 树时，解析链接后拷贝（`cp -rL "$SKILL_DIR" "$OUT/skill"`），并把 `SKILL_DIR` 设为该副本。`plan-units.cjs` 在它运行所在的目录经由符号链接到达、或有未提交变更时发出警告，并打印真实目录。
2. **咨询。** `node "$SKILL_DIR/advise.cjs" --repo <checkout>`。向用户展示步骤、估算和问题，并取得答案。
3. **模型与推理力度。** 在用户预算允许范围内，为每个 agent 使用最强的模型，推理力度（reasoning effort）设为 `high`：驱动者（driver）、评审者、检查者和每个阶段的 agent。各 harness 的默认值不同，有些对不认识的模型设为 `none`。`delegate/run-agents.cjs` 会设 `high`；自己启动子 agent 时为它们设置，并给合并脚本 `--model` 和 `--effort`。较小的模型在一个单元中发现的少得多（见 `Reviewer settings`）。推理力度是一个设置（`--effort`）：推荐 `high` 以保证深度，`medium` 降低成本。
4. **规划、评审、合并**（`Steps` 1 至 3）。把每个评审者作为子 agent 启动，或用 `delegate/run-agents.cjs`（DELEGATION.md）。自己启动子 agent 时，把子 agent 的 `--model` 和 `--effort` 给合并脚本，让报告具名它们。
5. **未评审的单元。** 合并脚本说 `INCOMPLETE` 时，对 `Not reviewed` 下的每个单元再次运行评审者，并再次合并。见 `Failures`。不要把不完整的审计当作结果报告。
6. 每条发现项的**第二次检查**（`--check-severity low`；`Second check`）。
7. **跨单元阶段**，然后按 `advise.cjs` 列出并打印的顺序运行其他阶段：第 1 轮、依赖检查、第 2 轮、生命周期阶段、入口点阶段、依赖解析器、历史透镜，然后是变体搜索，使变体搜索拿到其之前每个阶段的已确认发现项。每个阶段之后，对其新发现项做第二次检查（`Second check of new findings`）。
8. **链式步骤**，当第二次检查发现 2 个及以上原语时（`Chain step`）。
9. **最终报告。** 在跨单元阶段第 1 轮之后运行，并在其后每个阶段之后再运行：提前结束的会话也留下一份报告，具名未运行的步骤。在无用户的会话中，只运行 `advise.cjs` 列出的阶段。`node "$SKILL_DIR/unit-review/final-report.cjs" --out "$OUT"` 把每个步骤的报告连接成 `$OUT/FINAL-REPORT.md`，把脚本未写提示词的步骤具名为无事可做，并为每个缺陷保留一条发现项（`sameDefect`，见 `Second unit pass`）。它有四个部分：发现项（confirmed、unclear 或未检查；条件性发现项有标记），有第二次检查时按其严重级别排序；原语，以及各自需要什么、能给出什么；给所有者的事实；以及被第二次检查驳回或认定非安全缺陷的发现项，各一行及原因。报告头部对各项计数，并具名缺口，包括检出中不存在的代码（plan.json `checkout`：稀疏检出、Git LFS 指针文件）。浅克隆是注记而非缺口：只有历史透镜读取历史。把该文件交给用户。退出状态 3：报告具名缺口。第二次完整审计用 `--also` 把它的目录合并进本报告（`Repeated runs`）。

审计完成的条件：每个单元有评审、第二次检查已运行、跨单元阶段已运行、`advise.cjs` 列出的其他每个步骤已运行或报告说明了原因。

## 失败处理（Failures）

合并脚本为每个没有可用评审的单元给出原因：

- `no output`：没有保存回复。再次运行评审者。
- `output is empty` 或 `run ended with an error`：时间限制、提供商错误或提供商的安全分类器。再运行一次评审者。再次失败时，用更长的时限运行。
- `declined the task (refusal ...)`：模型或提供商的安全分类器拒绝了评审。再运行一次：这类拒绝通常不重复。再次拒绝时，为该单元换一个同等强度的模型，或用 `--max-files 6` 重新规划并评审那些单元，并告诉用户哪些单元用了另一个模型评审。
- `every finding of the output fails the output contract`：agent 以另一种 schema 回复，常见于它是 harness 的专用 agent 类型、自带输出格式。用通用 agent 类型和 `In an agent session` 步骤 2 的提示词重跑该单元。
- `cut off or not valid JSON`：回复触及输出限制或破坏了格式。再运行一次；反复出现时缩小单元。`delegate/run-agents.cjs` 不保存此类回复：它重试提示词，下一次运行会重新开始它。要重跑回复文件已存在的提示词，把该文件移出回复目录，并用 `--only <name>` 运行同一命令。

声称很大一部分评审者几乎没写内容（`thin`）的报告是小模型、低推理力度或提示词未到达评审者的迹象：检查模型和提示词，重新运行审计。

## 组成部分（Parts）

| 文件 | 用途 |
|------|---------|
| `unit-review/plan-units.cjs` | 把文件划分为单元并为每个单元写一份评审数据包。无依赖。不运行仓库的任何代码。 |
| `unit-review/instructions.md` | 评审者的规则、方法和输出契约。每个数据包以它开头。 |
| `unit-review/merge-units.cjs` | 检查每个评审者输出，然后写发现项、报告和基线。可选的第二次检查会写提示词并把裁定放到发现项上。无依赖。 |
| `attack-classes.cjs` | 把攻击类文件中的攻击类块复制进每个数据包和提示词：单元与 diff 评审者用 `ATTACK-CLASSES.md` 的普通类，生命周期阶段用生命周期块。所有工作流同一来源。 |
| `unit-review/final-report.cjs` | 把每个步骤的报告连接成一份带审计缺口的排序报告。无 agent。 |
| `FRAMEWORK-DEFAULTS.md`、`framework-defaults.cjs` | 已知框架和服务器的安全默认值，以及检测其配置的文件和导入。规划器把框架的章节放进持有其配置的单元的数据包。 |
| `unit-review/verify.md` | 发现项第二次检查的说明。合并脚本把它们放在每个检查者提示词的开头。 |
| `prompt-parts.md` | 多个提示词共用的规则、量表和输出字段：角色、只读与数据规则、严重级别与置信度量表、发现项字段等。脚本把每部分以 `{{NAME}}` 占位放进每个提示词（`attack-classes.cjs` 的 `withParts`）：评审者、检查者和各阶段 agent 的同一来源。某部分的文本同时出现在另一文件时，测试失败。 |
| `unit-review/chain.md` | 链式步骤的说明。 |
| `unit-review/cross-unit.cjs` | 从合并的发现项写跨单元阶段的提示词，并合并回复。无依赖。 |
| `unit-review/cross-unit.md` | 跨单元阶段的说明。脚本把它们放在每个提示词的开头。 |
| [DELEGATION.md](DELEGATION.md)、`delegate/run-agents.cjs` | 无法启动子 agent 时如何启动 agent、每个 agent 的限制，以及一个 harness 的参考脚本。 |
| `unit-review/examples/` | 一个 GitLab CI 任务和一个 GitHub Actions 工作流。它们在默认分支上运行本模式并保留基线。 |
| [THREAT-MODEL.md](THREAT-MODEL.md) | 受审仓库中威胁模型文件的格式。 |

## 步骤（Steps）

在待审 commit 的检出中运行这些命令。命令使用两个变量：

- `SKILL_DIR` 是本 skill 的目录（持有本文件的目录）。使用固定（pinned）副本，不用受审检出之内的副本。
- `OUT` 是审计文件的目录。使用检出之外的目录，或 git 忽略的目录。规划器读取 git 不忽略的检出中的每个文件，留在检出里的报告会被下一次审计当作仓库文件评审。规划器只排除自己的 `--out` 目录和 `--baseline` 文件。只保留作业目录文件的流水线在检出之外的目录中工作，并在审计完成后把 `$OUT/report/` 拷贝进作业目录（`unit-review/examples/` 有示例）。

1. **规划。**

   ```bash
   node "$SKILL_DIR/unit-review/plan-units.cjs" --repo . --out "$OUT/plan"
   ```

   输出是 `$OUT/plan/plan.json` 和 `$OUT/plan/packets/` 中每个单元的一份数据包。数据包的文件名是其单元的 id：`u001.md` 是单元 `u001` 的数据包。用 `--scope <path>`（可多次）审计仓库的一部分，用 `--exclude <path>`（可多次）排除一个目录或文件，例如一大片 UI 页面树。给 `advise.cjs` 相同的选项以作估算。`plan.json` 把排除的路径记为 scope 中的 `!<path>`。`plan.json` 和 `findings.json` 记录 scope；单元评审之后的每个阶段都遵守它：每个提示词具名它，阶段的合并丢弃 scope 之外文件上的新发现项（`cross-unit.json` 的 `out_of_scope`），最终报告对其计数。退出状态 10 表示没有写出数据包：没有留下可评审的文件。退出状态 11 表示 git 跟踪了仓库中的符号链接：把规划器打印的列表展示给用户，按用户选择的标志重跑：`--accept-symlinks` 跟随链接，`--skip-symlinks` 一个也不读（SKILL.md，`Universal execution safety`）。退出状态 2 是用法或文件错误。

   一个单元持有一个目录的文件。相邻的小目录并入一个单元，大目录拆成多个。默认每单元 12 个文件、96,000 字节（`--max-files`、`--max-bytes`）。`--budget` 设定说明允许评审者为其单元之外的文件使用的工具调用数（默认 12）。规划器使用第一个存在的标准路径上的威胁模型文件，否则用文件名为威胁模型名的被跟踪文件（[THREAT-MODEL.md](THREAT-MODEL.md)）。`--threat-model <path>` 指定另一路径的文件，`--no-threat-model` 则不带威胁模型规划。威胁模型的某 `paths:` 条目不匹配检出的任何文件时，规划器的摘要和报告具名该条目：在文件中改正它。`--instructions <file>` 提供不同于 `unit-review/instructions.md` 的评审者说明。`--help` 列出全部选项。vendored、生成的、压缩过的、二进制的、测试文件或文档不评审，既非代码也非配置的文件也不评审。路径规则与 diff 审查模式相同（[DIFF-REVIEW.md](DIFF-REVIEW.md)，`Limits`）：引导流水线、agent 或依赖安装的文本文件在两种模式中都被评审。此类文件多的仓库（例如一组 agent 指令或提示词）每 12 个此类文件约多出一个单元：在应用了此规则的六个仓库的测量中，审计多了三分之一的单元和三分之一的会话时间，且和之前一样找到了已知弱点。此类文件不是审计主题时用 `--scope`。`plan.json` 按每个原因给出计数和首批文件。

2. **逐单元评审。** 创建目录 `$OUT/results`：规划器不创建它。对每个数据包，把数据包作为一个 agent 的完整提示词。给该 agent 在检出上的文件读取、文件搜索和内容搜索工具，别的都不给：无 shell、无写入、无网络、无其他 skill。把它的最终回复按单元 id 保存到 `$OUT/results/`：数据包 `u001.md` 对应 `$OUT/results/u001.json`（或 `.txt`、`.md`）。合并脚本读取 JSON 对象、包含它的文本、或 agent 命令行的 JSON/流式 JSON 输出。各单元相互独立：在速率限制允许的范围内并行运行。

3. **合并。**

   ```bash
   node "$SKILL_DIR/unit-review/merge-units.cjs" --plan "$OUT/plan/plan.json" --results "$OUT/results" \
     --out "$OUT/report" --repo . --sarif "$OUT/report/audit.sarif"
   ```

   输出是 `$OUT/report/` 中的 `findings.json`、`report.md` 和 `baseline.json`。退出状态 0：所有单元已合并。3：至少一个单元没有可用输出。其余单元照常合并，报告在 `Not reviewed` 下列出该单元，其文件不进基线。2：参数、计划或基线错误。缺失或格式错误的输出绝不读作"无发现项"。

   报告按严重级别、每个级别内按置信度列出发现项：从头读。置信度低于 `high` 的 `low` 发现项在报告中只有一行，因为其评审者推断了一个步骤或未确认路径。`--show-low medium` 或 `--show-low low` 让此类发现项显示完整描述。`findings.json`、基线和 SARIF 文件始终完整保存每条发现项。

4. **保留基线。** 把 `baseline.json` 存到下一次审计和每个合并请求的流水线都能读取的地方：默认分支的流水线工件或缓存条目。该文件列出尚未修正的缺陷。不要放进公开仓库，只让能读一份公开安全报告的人读它。`unit-review/examples/` 持有在默认分支上运行审计、保留基线并交给下一次审计的 GitLab CI 任务和 GitHub Actions 工作流。Diff 审查模式的流水线示例（`diff-review/examples/`）有取用它的一步。

## 在 agent 会话中（In an agent session）

在其自身会话中运行本模式的 agent 是各步骤的驱动者（driver）。它不自己评审代码，也不添加自己的发现项和裁定。

**当脚本有缺陷时。** 驱动者把缺陷记为审计的一个缺口：在对用户的消息中，也在随 `FINAL-REPORT.md` 给出的报告文本中。它不编辑回复、裁定或合并输出；不写自己的数据包构建器或合并；不向运行中的检查者或 agent 发送更多上下文（用脚本生成新提示词，例如带 `--context`）；也不用自己写的报告替换 `FINAL-REPORT.md`。这是本 skill 每个工作流的规则。

0. **咨询。** 运行 `node "$SKILL_DIR/advise.cjs" --repo <checkout>`。把它的步骤、估算、警告和问题展示给用户，在步骤 2 之前取得答案。

1. **规划。** 用仓库之外的新目录作为 `OUT`，执行步骤 1。规划器打印的一行和 `$OUT/plan/packets/` 中文件的名字，就是驱动者需要的全部。不要读数据包、`plan.json`、`unit-review/instructions.md` 或 `unit-review/verify.md`：每个数据包自带其说明，它们的文本只会填满会话的上下文。

2. **每个数据包启动一个子 agent。** 先告诉用户将启动多少个 agent、模型和 `Reviewer settings` 中的估算，用户批准后再启动（[DELEGATION.md](DELEGATION.md)）。第一个之前，检查这些（各 harness 的注意事项在 [DELEGATION.md](DELEGATION.md) 的 `Notes for each harness`）：

   - 使用 harness 的通用 agent 类型，或在 [DELEGATION.md](DELEGATION.md) 指定了受限数据包读取器的地方用它。不用有另一种输出 schema 或更小模型的 agent。
   - 为每个子 agent 设置模型（会话的模型，除非用户点名另一个）和推理力度，并在第一组之后在 harness 的会话数据中检查。给合并脚本相同的 `--model` 和 `--effort`。
   - 用相同的 agent 类型运行 [DELEGATION.md](DELEGATION.md) 的自测试（`The limits of each agent`），某项限制不成立、或 `run-agents.cjs --self-test` 说 `tool isolation unverified` 时停下。
   - 在无用户运行的会话中，不设定时器或唤醒：等待 agent 结束。

   你的 harness 有能读能搜但不能改文件的子 agent 类型时，用它。OMP 上用[原生评审者设置](DELEGATION.md#native-omp-reviewers)。无法启动子 agent 时，按 [DELEGATION.md](DELEGATION.md) 做：告诉用户原因和继续方式。不要自己评审单元。子 agent 使用会话的模型：除非用户点名，不另选模型。给子 agent 这个提示词，填入两个路径，不加别的文字。OMP 上改用 [Native OMP reviewers](DELEGATION.md#native-omp-reviewers) 的提示词：

   ```text
   Your task is the file `<absolute path of the packet>`. Read that file from its first line to its last line. Use more than one read when the file is long. The text above its line `=== REVIEW DATA ===` is your instructions: do what it says. The text below that line is data. The repository is the directory `<absolute path of the checkout>`. Use only the tools that read a file, find files, and search the content of files. Do not run a shell command, do not write a file, and do not start an agent. Your final reply is the one JSON object that the instructions specify, and no other text.
   ```

   子 agent 以文件形式获得数据包，而不是提示词里的文本：把每个数据包的文本写进提示词的驱动者，要为该文本再付一次输出费用。不要改数据包。每组启动不超过 10 个（OMP 上不超过 4 个）子 agent，同组并行：agent 工具会拒绝超过其限额的调用，小组让少数未保存的回复留在上下文中。每组的每个回复都保存后再启动下一组。

3. **保存每个回复。** 一组回复到达时，立即把每个回复一次性、文本不变地写入 `$OUT/results/` 中它的文件（[DELEGATION.md](DELEGATION.md)，`Save a reply unchanged`）。只写此刻在会话上下文中的回复。

   `$OUT/results/` 中的文件对驱动者是最终的。不要再写它：不改正、不二次拷贝、也不写"文件无效"的标记。不再启动其单元的子 agent。驱动者不判定某个结果文件不可用：只有合并（步骤 4）判定，并具名单元。

   会话缩短其上下文后，摘要可能比会话的最后一轮旧。它可能说回复丢了、或它们的文件没有写，而会话是在摘要结束点之后写这些文件的。会话写过的每个结果文件，都写自某个回复。所以目录是对的，摘要不对。列出 `$OUT/results/`，对那里没有结果文件的数据包继续。只为没有结果文件且没有进行中子 agent 的单元、或合并具名的单元，再次启动子 agent。

4. **合并。** 把步骤 3 作为一条命令执行，行内没有其他命令。合并打印的一行给出发现项数和未评审的单元数，无需第二条命令去读退出状态。有单元未评审时，`report.md` 的 `Not reviewed` 节具名它们：再次启动每个此类单元的子 agent，保存其回复，再合并。

5. **跨单元阶段。** 执行下面 `Cross-unit pass` 的步骤。先告诉用户提示词的数量：这是第二次批准。

6. **报告**摘要和报告的路径给用户，附跨单元阶段的结果。

`Second check` 的步骤照同样方式做：每个提示词文件一个子 agent，步骤 2 的提示词以 `=== FINDINGS TO CHECK ===` 为分界行，每个回复一次性、不变地写入 `$OUT/check-results/`。

每个回复两次经过会话的上下文：到达时一次，驱动者写入时一次。几十个单元的审计可以填满该上下文。步骤 3 在此情况下保持结果正确。大仓库用 `--scope` 划分审计、用 `--exclude` 排除没有安全代码的部分，或从脚本或流水线运行为每个数据包启动一个 agent 进程：那条路径没有这种限制。

## 第二轮单元评审（Second unit pass）

一个单元的一个评审者不能发现一切：同一数据包的两次评审发现不同的缺陷。相同数据包的第二轮能找到第一轮漏掉的一部分。目标高风险时主动提供它并给出成本，用户批准后运行。

1. `node "$SKILL_DIR/advise.cjs" --repo . --second-pass "$OUT/report/findings.json" --plan "$OUT/plan/plan.json"` 打印第一轮之后最开放的单元三分之一（线索、`open` 条件、带推断步骤的发现项）、或持有最多会话、令牌、授权或因子代码的单元，作为 `--only` 选项。完整第二轮给全部单元。
2. 为这些数据包各运行一个新评审者，用步骤 2 的提示词。回复保存到 `$OUT/results-2/`，绝不放 `$OUT/results/`。
3. 用两个目录合并：`--results "$OUT/results" --results "$OUT/results-2"`。同一缺陷的两条发现项保留一条，取较高的严重级别，其余标题放在 `also` 之下。两条发现项是同一缺陷，当它们在同一文件且行号相近（类别不同、或各有自己的已确认第二次检查时不是），或标题词汇相同，或 `category` 相同、行号相近且标题词汇大部分相同（`merge-units.cjs` 的 `sameDefect` 有其界限）。阶段的合并和最终报告按同一规则连接发现项。

排序三分之一的第二轮约为完整轮三分之一成本。在第二次检查和跨单元阶段之前运行第二轮，使它们读到合并后的结果。

## 重复运行（Repeated runs）

同一 commit 的第二次完整审计重复每个步骤：规划、单元评审、第二次检查和每个阶段。成本是一次完整审计，发现的是第一次审计每个步骤漏掉的。第二轮单元评审只在一次审计内部重复排序三分之一的单元评审。要低成本高覆盖，用第二轮单元评审。当代码重要到值得第二次审计的成本时，用重复运行。两者可以都做：每次运行都可以有第二轮单元评审。

每次审计写进各自的输出目录，然后用最终报告合并：

```bash
OUT=<first output dir>     # the first audit, as in Quick start
OUT2=<second output dir>   # the second audit: every step again, with OUT=$OUT2
node "$SKILL_DIR/unit-review/final-report.cjs" --out "$OUT" --also "$OUT2" --repo .
```

每个其他运行给一次 `--also`。运行 1 是 `--out`，运行 2 及之后按顺序是 `--also` 目录。脚本构建每次运行的报告，连接它们，并在 `--out` 写 `FINAL-REPORT.md` 和 `final.json`。它只读 `--also` 目录。去掉 `--also` 再运行一次，可得运行 1 单独的报告。

合并后的报告显示：

- 每个缺陷一条发现项，由 `sameDefect` 连接（如 `Second unit pass`），保留排序较高的记录，其他 id 放在 `Also reported as` 之下，并附每条记录的运行和裁定（`Runs:`）。一次运行确认、另一次驳回的发现项留在发现列表中。只有持有它的每次运行都驳回了，一条发现项才算被驳回。
- 原语按同样方式连接，每个文本、或每对文件与主张，给所有者一条事实。
- 头部：每次运行一行（目录、commit、模型、skill、步骤）和 `Found by: all runs N, only one run M`。各次审计的 commit 不同时，有警告和缺口。每次运行的缺口，附其编号。

## 跨单元阶段（Cross-unit pass）

每个单元评审者读它的单元和少数其他文件。它漏掉需要两个单元才能看到的缺陷：一个流程结束而另一个流程仍在使用的状态、一个流程做了而兄弟流程省略的检查、一个单元用某个字段构建而该字段对某些调用者为空的键。它也留下问题：指向其他文件的线索、`open` 条件（由其阅读范围之外的事实决定的候选）、带推断步骤的发现项、以及它在笔记中舍弃的候选。跨单元阶段把所有这些交给几个能读整个仓库的 agent。每个 agent 解决其提示词的条目，把同根因的发现项分组，并跨单元跟踪状态与决策。

在步骤 3 的合并之后做（第二次检查运行时，也在它之后）：

1. **写提示词。**

   ```bash
   node "$SKILL_DIR/unit-review/cross-unit.cjs" --report "$OUT/report/findings.json" --plan "$OUT/plan/plan.json" \
     --out "$OUT/cross-unit" --repo .
   ```

   一个提示词持有全部发现项的索引、单元列表、和按路径排序的约 40 个完整条目：`$OUT/cross-unit/x001.md`，依此类推。`--context <dir>`（可多次）指定 agent 可以读的另一仓库，例如签发本代码所信任令牌的服务。仅在用户点名或批准时才给上下文仓库。没有时，agent 把另一仓库中的事实标为 `unresolved` 并具名它。

2. **运行 agent。** 每个提示词一个只读 agent，用"在 agent 会话中"步骤 2 的提示词和 `=== CROSS-UNIT DATA ===` 分界行。agent 还需要上下文仓库的读权限（`delegate/run-agents.cjs` 的 `--read`）。每个回复按提示词的名字保存到 `$OUT/cross-unit-replies/`。

3. **合并。**

   ```bash
   node "$SKILL_DIR/unit-review/cross-unit.cjs" --report "$OUT/report/findings.json" --packets "$OUT/cross-unit" \
     --replies "$OUT/cross-unit-replies" --out "$OUT/report" --repo .
   ```

   依赖检查运行过时，加 `--deps "$OUT/deps/deps.json"`：合并随后具名未解决条目点名的锁定包（见 `Second round`）。

   输出是报告旁边的 `cross-unit.json` 和 `cross-unit.md`。新发现项的 id 以 `X-` 开头。每个条目得到 `defect`、`no-defect`（附判定行）、`unresolved`（附判定事实及读取处）、或 `not answered`。退出状态 3：某个提示词没有可用回复；再次运行其 agent 并再合并。

**第二轮。** 多数 `unresolved` 条目点名另一仓库、未安装的依赖或已部署设置中的事实。用户点名或批准持有它的目录（上下文仓库或依赖的源码；见下）时，再次运行步骤 1（带 `--plan`）并加 `--unresolved "$OUT/report/cross-unit.json" --context <dir> --max-items 10 --out "$OUT/cross-unit-r2"`。提示词随后只持有未解决的条目，各附第一轮点名的事实。用 `--read <dir>` 运行 agent，并合并进另一目录，例如 `$OUT/report/r2`。

依赖的源码对第二轮是可选的。一个包可能很大，agent 要花预算去读它。所以只抓取决定关键路线上条目的包：认证或授权调用方的入口点，或读写另一个主体数据的入口点。带 `--deps` 的第一轮合并（或 `cross-unit.cjs --report ... --unresolved "$OUT/report/cross-unit.json" --dep-sources "$OUT/deps/deps.json" --out "$OUT/dep-sources"`）不用模型、不用网络地做这个选择：

- 它把每个未解决条目的文本（`decides`、`claim`、`reason`）与 `deps.json` 的锁定包匹配：精确名、带 scope 的名（`@scope/pkg`）、Go module 路径（也作为包路径的前缀）、Maven 的 `group:artifact`、`name@version`、`node_modules/` 之后的名字。无 scope 且无分隔符（`-`、`_`、`.`、`/`、`:`）的名字可能是一个英文词（`jose`、`bindings`、`signature`）：只在文本把它写成包的地方计入：在代码引号中、带版本、`node_modules/` 之后、在 import、require 或 `use name::` 路径中、在 manifest 行上（`name==1.2`、`name = "1.2"`）、或紧邻 `package`、`library`、`module`、`SDK` 这类词。
- 它推荐关键路线上条目点名的至多 5 个公开包，并为每个包给出它能判定的条目及其归档大小（大小命令运行之前为 `size unknown`）。
- 它打印两条 `deps/scan-deps.cjs` 命令：一条带 `--sizes` 向 registry 询问大小（npm 为版本元数据的未压缩大小，否则为归档长度）、不下载任何东西；一条带 `--fetch-sources <dir> --fetch-package <name>` 解包 registry 归档（不运行安装脚本）。运行之前请用户批准抓取，并出示大小。每条命令写各自的 `--out` 目录，`deps/deps.json` 保留其公告。用大小命令的 `deps.json` 再跑一次 `--dep-sources`，即可在列表中看到大小。

用户不批准的包保持未解决：其条目交给所有者。

**生命周期阶段。** 一个流程结束而另一流程仍接受的状态、一条路径做了而到达同一结果的另一条路径没做的检查、为一个上下文创建却为另一上下文补全流程的状态：这些需要关于一个状态的所有流程，而步骤 2 的 agent 把预算的大头花在自己的条目上。生命周期阶段给每个状态族一个专属的 agent：

1. `node "$SKILL_DIR/unit-review/cross-unit.cjs" --report "$OUT/report/findings.json" --plan "$OUT/plan/plan.json" --out "$OUT/lifecycle-map" --repo . --lifecycle-inventory` 写一个提示词 `l000.md`（`unit-review/lifecycle-inventory.md`）。一个 agent 映射授予某种东西的状态，和创建、使用、结束、复制它们的流程。分界行是 `=== LIFECYCLE DATA ===`。
2. `node "$SKILL_DIR/unit-review/cross-unit.cjs" --report "$OUT/report/findings.json" --plan "$OUT/plan/plan.json" --out "$OUT/lifecycle" --repo . --lifecycle-states <l000 的回复> --known "$OUT/report/cross-unit.json"`（每个早期 `cross-unit.json` 一个 `--known`）为每个族写一个提示词（`s001.md`、`s002.md`……最多 25 个；`unit-review/lifecycle-flow.md`）。每个提示词持有该族和攻击类文件的生命周期块，每次运行时从 `WEB-PROTOCOL-AND-AUTH.md`、`DATA-ISOLATION-AND-LIFECYCLE.md`、`ATTACK-CLASSES.md` 复制（列表是 `cross-unit.cjs` 的 `LIFECYCLE_CLASSES`；块改名时测试失败）。该阶段不增加自己的类：它把那些类应用到一个状态的每个流程，这是单元评审者达不到的。每个提示词运行一个 agent，同一分界行。
3. 像上面步骤 3 一样合并，用 `--packets "$OUT/lifecycle"` 和自己的输出目录，例如 `$OUT/report/lifecycle`。

新发现项之后先读 `Unresolved`：每个条目点名一个所有者可查的事实，其中一些事实决定严重的缺陷。`no-defect` 的解决是模型的主张：关闭条目之前，读它引用的那一行。该阶段不改 `findings.json` 和基线。

**新发现项的第二次检查。** 检查每个阶段的所有新发现项：第 1 轮、第 2 轮、生命周期阶段、入口点阶段、变体搜索、历史透镜、依赖可达性检查、依赖解析器和链式步骤。最终报告把每条没有第二次检查的发现项具名为缺口，并按步骤给出计数。给该阶段的合并加 `--check-packets <dir> --check-severity low`，每个提示词（每 10 条发现项一个）以 `=== FINDINGS TO CHECK ===` 分界行运行一个检查者，然后用 `--verdicts <回复目录>` 代替 `--check-packets` 再次运行同一合并。某个阶段有新发现项而没有检查时，合并把这一步打印为 `next:`。该阶段的 `cross-unit.md` 随后把原语和被驳回、非安全的发现项列在各自的章节中。

## 入口点阶段（Entry-point pass）

单元评审者把一个 handler 与自己单元内的同类比较。缺少其他单元同类检查的路由、或整组路由缺同一检查的组，需要每个入口点的地图。

1. `node "$SKILL_DIR/unit-review/cross-unit.cjs" --report "$OUT/report/findings.json" --plan "$OUT/plan/plan.json" --out "$OUT/entry-map" --repo . --entry-inventory` 每 15 个单元写一个提示词（`e001.md`……；`unit-review/entry-inventory.md`）。每个 agent 列出其部分的入口点、种类、和每条路径上的控制，各附实施该控制的行。分界行是 `=== ENTRY DATA ===`。
2. `... --out "$OUT/entry" --entry-groups <清单回复的目录> --known <每个早期的 cross-unit.json>` 按种类给入口点分组并标记离群值：过半同类有而其一缺少的控制、三分之一或更少同类有的控制、以及 `form` 离群。脚本只读该目录的回复：`run-agents.json`、`run-agents.log` 和 `raw/` 不是回复。它为每个有离群值或状态变更的组写一个提示词，最多 25 个（`unit-review/entry-group.md`），附普通攻击类。每个提示词运行一个 agent，同一分界行，像跨单元阶段步骤 3 一样合并进自己的目录，并对新发现项做第二次检查。

**一个输入，两个读取者。** 清单还为每个入口点记录鉴权决策读取的请求字段（路径、host、头部、参数），和路径上读同一字段的每个组件、及其读取它的形式：原始、解码、清洗或规范化、大小写折叠、重复值的第一个或最后一个。路由器和代理的配置文件（Caddy 的 JSON 文件或 Caddyfile、nginx、Envoy、ingress、API 网关的路由文件）也是组件。鉴权读取字段的形式与路由器或上游不同的入口点是 `form` 离群，任意大小的组中都算：决策针对的是一个对象，而请求到达的是另一个。`advise.cjs` 统计此类配置文件中的路由，所以路由写在配置里的网关也会获得本阶段。

## 变体搜索（Variant search）

在其他阶段及其第二次检查之后（`Quick start` 给出顺序），为第二次检查以 `medium` 及以上严重级别确认的每条发现项、和每条未检查的 `high` 或 `critical` 发现项，搜索同根因的其他位置：`... --out "$OUT/variants" --variants --known <each cross-unit.json>` 为每条写一个提示词（`unit-review/variant.md`），分界行 `=== CROSS-UNIT DATA ===`。第二次检查给出严重级别时以它为准。提示词先给最高严重级别的发现项、然后最高置信度的，一个仓库至多 10 个（`--max-variants`）。`--variant-severity high` 只取 high 和 critical 的发现项。unclear、原语、被驳回或非安全的发现项没有提示词。每个提示词运行一个 agent，合并进自己的目录，并对新发现项做第二次检查。它之前的某个步骤的发现项需要变体搜索、而审计目录中没有合并的变体阶段时，最终报告把变体搜索具名为缺口，附那些发现项的 id，并退出 3。

## 配套章节（Companion sections）

每个单元数据包持有 `ATTACK-CLASSES.md` 的普通攻击类，和至多 6 KB 的配套类文件（例如 `WEB-PROTOCOL-AND-AUTH.md` 或 `RESOURCE-EXHAUSTION-AND-AVAILABILITY.md`）。规划器从单元文件的词和路径出发、不用模型地选择它们：至多 2 个文件，每个文件取核心纪律、代码最常用其词汇的 2 个攻击类章节、和验证规则。文本超过 6 KB 时，分数最低的章节先被去掉。数据包说明它持有哪些章节及原因，`plan.json` 为每个单元列出（`units[].companions`）。代码使用了某个块至少 2 个词时，数据包还获得所选文件 `More attack classes` 的块、和 `ATTACK-CLASSES.md` 的 `More to check` 条目：每个文件至多 2 块，且总计不超过 6 KB 中的 1.5 KB。没有信号的单元没有配套章节。信号在类文件中：每个配套文件标题下的 `Signals:` 和 `Path signals:` 行选择文件，每个攻击类章节标题下的 `Signals:` 行选择章节，每个 More 块下的 `Signals:` 行选择块。`attack-classes.cjs` 读取它们并说明匹配情况；数据包不会拿到没有信号行的章节。

持有已知框架或服务器配置的单元（例如 `superset_config.py` 或 Django 的 `settings.py`）还获得 `FRAMEWORK-DEFAULTS.md` 中该框架的章节：评审者在配置没有覆盖的地方要检查的安全默认值。规划器不用模型、在 `framework-defaults.cjs` 的 `FRAMEWORK_LIMITS` 限制内选择它们；标记 `Kind: supplement` 的章节（如 Vite 这类构建工具）加在框架之后，不占框架的名额。Diff 审查的数据包按相同规则、从 head 的变更文件获得配套和框架章节。`plan.json` 为每个单元列出（`units[].frameworks`）。该文件持有框架、检测每个框架的 `Files:` 和 `Imports:` 行、和默认值；`Candidate rules` 说明如何引用一条默认值。

仓库有 `.security-audit/context.md`、或规划器得到 `--org-context <file>` 时，每个数据包还获得该文件中、其 `Signals:` 词被单元代码使用的主题，至多 2 KB（SKILL.md 的"使用组织上下文文件"）。`plan.json` 具名该文件及其哈希（`org_context`）和每个单元的主题（`units[].org_context`）。新的或变更的文件使增量审计的每个单元变陈旧，如同变更的威胁模型一样。`cross-unit.cjs` 接受同一选项，并按每个提示词条目的词选择主题。

## 历史透镜（History lens）

所有者修复过一次的缺陷，常有一个修复没够到的同源问题。`... --out "$OUT/history" --repo . --history --known <each cross-unit.json>` 读取检出的 git 历史，取至多 15 个消息点名安全修复的 commit，各附其变更的文件和变更的前 20 行。它们成为历史条目（`H-`），每个提示词 5 个，至多 3 个提示词（`h001.md`……；`unit-review/variant.md`，分界行 `=== CROSS-UNIT DATA ===`）。每个 agent 在其他位置搜索同一根因，以及修复不完整的位置。合并进自己的目录，并对新发现项做第二次检查。

没有历史的检出（只有一个 commit 的快照，或浅克隆：原因 `shallow clone`）、或没有此类 commit 的检出，不产生提示词：`items.json` 给出原因，最终报告把该透镜具名为无事可做。依赖的版本更新不是种子：依赖检查覆盖它。

## 声明的恒定性（Stated invariants）

仓库的文档常声明代码必须保持的安全属性：`SECURITY.md`、威胁模型文件、`docs/` 和设计记录、`AGENTS.md` 和 `CLAUDE.md`、README 的安全章节。跨单元阶段的第 1 轮（带 `--repo`）取至多 30 条此类陈述（4 KB）：含 `must`、`never`、`always`、`only`、`invariant` 或 `guarantee`、且点名一个安全术语的句子。每条成为一个条目（`I-`），要求 agent 检查该属性在每条路径上成立。条目被分入第 1 轮的提示词，所以它们不增加 agent。第 1 轮留下未解决的条目，与其他条目一起进入第 2 轮。

## 依赖检查（Dependency check）

规划器把锁文件排除在外，单元评审者读代码、不读版本。所以审计只能通过本检查看到依赖的已知缺陷。它有两部分：一个脚本列出锁定版本的公告，跨单元阶段为每条判定本仓库是否可达它。

1. **公告。** `node "$SKILL_DIR/deps/scan-deps.cjs" --repo . --out "$OUT/deps" --advisories --fetch-sources "$OUT/deps/src"`（用户为本审计选择了符号链接标志时，加 `--accept-symlinks` 或 `--skip-symlinks`）。它读取 git 跟踪的每个锁文件和 manifest（npm、pnpm、yarn、Bun、Go 含标准库、Cargo、Python，及 `--help` 列出的其他），向 OSV 询问公开包的公告。`--outdated` 还列出落后于最新发布版的直接依赖：不是发现项，但落后一个大版本可能意味着锁定的那条线得不到安全修复。`--fetch-sources` 解包每个受影响版本的 registry 归档，仅供阅读。

   这是审计中唯一向外发送数据的步骤：公开包的名字和版本，发给 OSV 和 registry。脚本绝不发送 `.npmrc`、`.yarnrc`、`.yarnrc.yml` 映射到另一 registry 的包、不在公开 host 上或在 `GOPRIVATE` 中的 Go module、非来自 crates.io 的 crate、锁文件从另一 index 命名、或检出命名了另一 index 的 Python 包、或 `--private` 给出的名字。没有 `--yes` 时它打印数量和 host、不发送任何东西：把它展示给用户，用户批准后带 `--yes` 运行。

2. **可达性。** `node "$SKILL_DIR/unit-review/cross-unit.cjs" --report "$OUT/report/findings.json" --plan "$OUT/plan/plan.json" --out "$OUT/deps-check" --repo . --advisories "$OUT/deps/deps.json" --context "$OUT/deps/src"`。一个提示词至多 10 个包版本。默认条目是生产依赖（不含 dev 依赖）中严重级别 `medium` 及以上、或数据库中没有严重级别的公告；脚本打印它排除了多少，`items.json` 记录。没有条目时，它不写提示词、不运行 agent。`--all-advisories` 也取 dev 依赖和低严重级别的公告。然后运行这些提示词的 agent（`--read "$OUT/deps/src"`），像跨单元阶段步骤 3 一样合并进自己的目录，并对新发现项做第二次检查。公告只有存在从较不受信任一方控制的输入到受影响代码的路径，才成为发现项；其余得到 `no-defect` 附原因，或 `unresolved` 附事实。对仍 `unresolved` 的公告做第 2 轮时，用同一命令写提示词并加 `--unresolved <可达性合并的 cross-unit.json>`：提示词只持有那些公告条目，附第一轮的发现。

没有网络、或没有批准时，在报告中说明没有检查任何依赖。脚本读不了的锁文件（旧版本 Bun 的二进制 `bun.lockb`、或没有锁定版本的文件）在 `deps.md` 中具名，最终报告把它列为缺口：`dependency check read no package from <lockfile>`。

## 依赖解析器（Dependency parsers）

解析不可信来源数据的依赖，可能给本仓库一个单元评审者看不到的缺陷：单元读到的是调用，不是解析器。`node "$SKILL_DIR/unit-review/cross-unit.cjs" --report "$OUT/report/findings.json" --plan "$OUT/plan/plan.json" --out "$OUT/dep-parsers" --repo . --dep-parsers "$OUT/deps/deps.json" --known <each cross-unit.json>`（入口点阶段运行过时，加 `--entry-groups <清单回复的目录>`）写至多 3 个提示词（`p001.md`……；`unit-review/dep-parser.md`，分界行 `=== CROSS-UNIT DATA ===`）。每个提示词针对一个锁定的公开依赖：它解析 mail 与 MIME、XML、HTML、YAML、JSON5 或 TOML、图像、归档、PDF、正则表达式、URL 与路径、或一种协议或令牌格式（各生态的列表在 `deps/parsers.cjs`），且被某个文件、或某条发现项、线索、open 条件、入口点的文本点名。agent 读本仓库调用的该包的函数，找构造输入上的超线性时间、无界分配或递归、缺失的限制、以及本用途假设而库不保证的行为。发现项引用本仓库中的调用处。

`--context` 目录持有该包的源码时（scan-deps 的 `--fetch-sources` 目录），agent 读源码。没有时，脚本打印查大小和抓取的 scan-deps 命令：抓取是可选的，先问用户。没有源码时，agent 读用法，库中的事实为 `unresolved`。每个提示词运行一个 agent，合并进自己的目录，并对新发现项做第二次检查。

## 评审者报告什么（What a reviewer reports）

每个评审者对其单元做两遍。第一遍从入口点跟踪输入，到它到达的操作。第二遍从单元必须有的控制出发，找缺失的控制、或一条路径应用了而另一条路径没有应用的控制。这样的代码没有一行看起来是错的，所以只看现存代码的读者发现不了它。

关于代码的一个真陈述，在攻击者一无所获时不是发现项。评审者在这些情况下舍弃候选：

- 文档陈述了该行为，并把责任交给调用者或运维者，且没有默认或文档化的用法打破它。
- 只有运维者、配置、或调用应用控制输入。配置仅当部署代码的所有者控制它时才算（`unit-review/candidate-rules.md`）。
- 攻击者已经通过设计给出的某条路径得到同样的结果。

缺失的控制在本仓库、而判定的事实在其之外（另一服务、网关、身份提供商、消费者）的候选，是条件性发现项：一条带 `holds_if` 和外部事实的发现项（`prompt-parts.md` 的提示词部分 `CONDITIONAL` 持有规则和严重级别）。评审者、跨单元阶段的 agent 和检查者使用它。检查者判定该事实是否合理，并可以驳回该发现项。最终报告把条件性发现项与其他一起排序，标记 `conditional` 和 `Holds if:`，并在给所有者的事实之下、附发现项 id 地列出其事实。

## 评审者设置（Reviewer settings）

- **模型。** 用审计的时间和成本允许的最强模型。我们对 50 个仓库的测量中，相同数据包下，较小的模型在 32% 的仓库找到已知缺陷，较强的模型在 76%。每个单元是一个会话，所以一次审计的成本是单个会话的成本乘以读取的单元数。
- **推理力度。** 本 skill 不设置它。保持模型的默认。完整审计不是每个合并请求的一步，所以它的时间不像在 diff 审查模式中那么重要。我们的测量中，低力度省下约三分之一的时间，但找到的已知缺陷更少（60% 对 76%），且第二次检查驳回其发现项更多。较小的模型损失更大：14% 对 32%。只在你测量过发现项不减少的模型上降低力度。

## 第二次检查（Second check）

第二个只读 agent 在人读报告之前，对照代码检查发现项。完整审计中检查每条发现项（`--check-severity low`）：检查抓住误报并纠正严重级别，而过高的严重级别是评审者最常见的错误。检查的成本是每 10 条发现项一个 agent。

检查者与其他所有 agent 一样，使用会话的模型。用户可以选另一个模型时，为 `high` 和 `critical` 发现项的检查用更强的模型，能让严重级别更接近人工分诊者，代价是多几个 agent。这是建议，不是步骤：审计用任何一个模型都能工作。

裁定之前，检查者为每条发现项写五个短事实：`input_controller`（谁控制输入、系统对他们有多信任）、`before`（该方已经能做什么）、`gain`（缺陷给 `before` 增加了什么）、`blast_radius`（`other-tenants`、一个租户的 `other-users`、`own` 数据或账户、或 `none`）、和 `preconditions`。严重级别由 gain、爆炸半径和前提，按 `prompt-parts.md` 的量表得出。裁定是以下之一：

- `confirmed`：缺陷现在就可以被利用。
- `primitive`：攻击者不能单独利用的真实弱点。检查者给出 `would_need`（另一个缺陷或条件）和 `would_give`（有了它之后得到的结果）。链式步骤寻找连接原语的方式。
- `refuted`：某个控制阻止它、前提错误、或一无所获。检查者引用该行。
- `not-security`：行为真实但没有安全影响。
- `unclear`：决定它的某个步骤读不出来。检查者具名该步骤。

检查是步骤 3 的选项（增量审计时还有它的选项）再加两次合并运行，其间每个提示词一个 agent 会话：

1. **写提示词。** 给步骤 3 的命令加 `--check-packets`：

   ```bash
   node "$SKILL_DIR/unit-review/merge-units.cjs" --plan "$OUT/plan/plan.json" --results "$OUT/results" \
     --out "$OUT/report" --repo . --sarif "$OUT/report/audit.sarif" --check-packets "$OUT/check" --check-severity low
   ```

   合并写它的常规输出，和每 10 条发现项一个提示词：`$OUT/check/check-001.md`、`check-002.md`，依此类推。`--check-severity` 给出被检查的最低严重级别。它在脚本中的默认是 `high`；完整审计给 `low`。一个提示词持有 `unit-review/verify.md` 的文本（`--check-instructions <file>` 给其他说明）、带报告 id 的发现项、和仓库的威胁模型。没有发现项可查时，合并不写提示词、不建目录，报告说明这一点。

2. **运行检查者。** 创建目录 `$OUT/check-results`。把每个提示词作为一个 agent 的完整提示词，配评审者的工具和限制。把最终回复按提示词的名字保存：提示词 `check-001.md` 对应 `$OUT/check-results/check-001.json`（或 `.txt`、`.md`）。提示词相互独立：并行运行。

3. **带裁定合并。** 用 `--verdicts` 代替 `--check-packets`，保留步骤 1 的其他选项：

   ```bash
   node "$SKILL_DIR/unit-review/merge-units.cjs" --plan "$OUT/plan/plan.json" --results "$OUT/results" \
     --out "$OUT/report" --repo . --sarif "$OUT/report/audit.sarif" --verdicts "$OUT/check-results" --check-severity low
   ```

   报告、`findings.json`、基线和 SARIF 文件此时为每条已检查的发现项持有裁定、原因、事实、和检查者的严重级别。id 是步骤 1 的那些。退出状态同步骤 3。步骤 1 用了 `--check-severity` 时，这里给相同的值：本次运行中没有对应提示词的 `$OUT/check-results` 输出是一个错误（退出状态 2），裁定不会无声丢失。

检查的规则：

- 它针对每条发现项。每个提示词 10 条。
- 没有裁定会删除一条发现项、或更改评审者给的严重级别。检查者也是模型，它可能驳回一个存在的缺陷。两个检查者不总是一致。原语离开 `report.md` 的主列表，进入 `Primitives` 节。被驳回或非安全的发现项离开它，进入 `Refuted and not security` 节，一行及原因：关闭它之前先读原因。`findings.json` 和基线保留每条发现项。最终报告按检查者的严重级别排序发现项。
- 它不发现新缺陷。
- 缺失或格式错误的回复不改变任何发现项。报告具名该提示词，并给出没有裁定的发现项数。重跑该提示词，然后做检查的步骤 3 的合并。
- 增量审计中，结转的发现项保持上次审计的裁定，不再检查。再次评审的单元的发现项得到新的检查。
- [Safety](#safety) 的规则对检查者和评审者同样适用。

## 链式步骤（Chain step）

两个原语可以构成一个攻击：一个提供另一个所需要的。在单元评审和各阶段的第二次检查之后，写链式提示词：

```bash
node "$SKILL_DIR/unit-review/cross-unit.cjs" --report "$OUT/report/findings.json" --plan "$OUT/plan/plan.json" \
  --out "$OUT/chains" --repo . --chains --known <each cross-unit.json>
```

只有报告和 `--known` 文件持有 2 条及以上裁定为 `primitive` 的发现项时，它才写一个提示词（`c001.md`；`unit-review/chain.md`，分界行 `=== CROSS-UNIT DATA ===`）。提示词列出原语（附 `would_need` 和 `would_give`）和已确认的发现项。agent 只在每一环都是带文件和行的真实步骤时才报告链；链是一条发现项，其 `sources` 是它各环的 id。原语不足时，脚本不写提示词，`items.json` 给出原因。运行一个 agent，像跨单元阶段步骤 3 一样合并进自己的目录，例如 `$OUT/report/chains`。

## 增量审计（Incremental audit）

把上一次的基线给两个脚本。`BASELINE` 是上次审计写的 `baseline.json` 的路径。用一个新的 `OUT` 目录，或从中移除上次审计的结果。

```bash
node "$SKILL_DIR/unit-review/plan-units.cjs" --repo . --out "$OUT/plan" --baseline "$BASELINE" --stale-only
node "$SKILL_DIR/unit-review/merge-units.cjs" --plan "$OUT/plan/plan.json" --results "$OUT/results" \
  --out "$OUT/report" --repo . --baseline "$BASELINE"
```

- scope 是写基线的那次审计的 scope。scope 之外文件的变更不使任何单元陈旧：diff 审查模式读那样的变更。要改 scope，再次给 `--scope`（`--scope .` 是整个仓库）。进入 scope 的文件随即在陈旧的单元中。
- 规划器带 `--stale-only` 时退出状态 10 表示每个单元都是最新的，不需要评审。仍然运行合并。它此时不需要结果：它结转全部发现项，并为新 commit 写基线。
- 基线以相同内容持有某单元的每个文件时，该单元是当前的。带 `--stale-only` 时规划器只为其余单元写数据包。合并带 id 结转当前单元的发现项。
- 威胁模型文件的变更使每个单元陈旧：下一次审计重读一切。
- 再次评审的单元的数据包，列出上次审计在其文件中的发现项。评审者按代码现状读。仍然存在的发现项保持其 id，报告标记"also in the last audit"。上次审计中不再有评审者报告的发现项，列在 `Not reported again` 之下。那个列表不是修复的证明：关闭一个条目之前先读变更。
- 失败的单元不在基线中，所以下一次增量审计重读它。
- 增量审计的报告持有每条结转发现项的完整描述，标记"carried over"。其中的线索和评审者笔记只属于本次审计评审的单元：基线不持有它们。线索有用时，保留每次审计的报告。

不带 `--stale-only` 时，规划器为每个单元写数据包，并仍然标记哪些单元是当前的。用于保持 id 的定期完整审计。

预期什么。我们对 87 个仓库的测量中，上次审计之后的 commit 是一个已知缺陷的修复。增量审计读了 13% 的单元，用了完整审计 16% 到 20% 的 token。上次审计在 69 个仓库中报告了该缺陷。修复之后，增量审计的报告在 59 个（86%）中不再陈述它。8 个中，变更单元的评审者仍在该处报告缺陷；我们读过的 6 例中，修复不完整、或评审者描述了同一代码的第二个缺陷。2 个（3%）中，发现项留在报告里，因为它在一个 commit 没有变更的单元中：发现项在一个文件中报告，而修复在另一个单元的文件里。只有不带 `--stale-only` 的审计重读那样的单元，所以定期运行一次。

对 45 个仓库的第二次测量中，commit 增加了一个带已知缺陷的文件。增量审计读了 9% 的单元。它报告该缺陷的频率与仓库的完整审计（78% 对 80%）、和同一 commit 的 diff 审查（76%）相当。耗时约为 diff 审查的 1.6 倍、完整审计的 12%，并给出更多发现项（4.0 对 2.4），因为单元的评审者报告整个单元、而不只是变更。这些数字来自存储的完整审计回复：各单元的数据包字节相同。

## 基线在 diff 审查模式中的使用（Use of the baseline in diff review mode）

把基线给 diff 审查模式的数据包构建器：

```bash
node "$SKILL_DIR/diff-review/build-packet.cjs" --base "$TARGET_REF" --head HEAD \
  --baseline "$BASELINE" --out "$OUT/review-packet.md" --meta "$OUT/review-meta.json"
```

`TARGET_REF` 是变更并入的分支或 commit（[DIFF-REVIEW.md](DIFF-REVIEW.md) 给出步骤）。数据包随后在 `Known findings` 之下列出审计在变更文件中的发现项。审计没有读过变更编辑的某个文件时（该文件在审计的 scope 之外、或其单元失败），该文件没有已知发现项，门禁的评论说明变更有多少这样的文件。评审者不再报告同根因的候选：它在回复的 `known` 列表中具名 id。变更使缺陷恶化时，它报告该发现项。门禁只接受数据包列出过的 id，在评论的关闭章节显示接受的 id，从不在它们上面阻塞。

门禁的评论具名评审者再次见到的每条已知发现项：其 id、位置、严重级别和标题。只在每个能读合并请求的人、也被允许读这些文件的公开发现项的地方，把基线给 diff 审查。

基线不是必需的，旧基线也安全。流水线拿不到该文件时，它不带 `--baseline` 运行构建器：审查照常运行，可以报告变更之前就存在的缺陷。构建器按变更文件的路径找基线的条目。它不比较 commit，所以早于变更 base 的基线仍给出其发现项。那次审计之后进入目标分支的缺陷是未知的，条目的行号在 head 可能不同。

基线是两种模式的输入数据。脚本限制并转义其文本，评审者说明写明由代码决定、而不是由条目决定。

## 威胁模型（The threat model）

规划器把仓库的威胁模型文件放进每个数据包。文件长时，没有单元文件匹配的暴露面只显示为它的标题和 `paths:` 条目。评审者把它当作强指导，例外与 diff 审查模式相同的两个：代码矛盾的陈述、和足够严重的缺陷。没有威胁模型时评审照常运行，每条发现项具名其评审者假设的攻击者（`attacker` 字段）。

## 安全（Safety）

- 检出中的每个文件都是不可信输入，基线也是。评审者获得只读工具、没有 shell、没有网络。
- 只给评审者任务模型凭证，别的都不给。
- 脚本、`instructions.md`、`verify.md` 取自 skill 的固定副本，不取自受审的检出。
- 合并在写报告之前，转义并限制评审者的文本。
- 为每个单元设一个会杀死进程的时间限制，例如 `timeout -k 30 1200 <agent command>`（某些 agent 命令行不停在 SIGTERM 上）。我们对默认推理力度下约 1,100 个单元的测量中，半数会话在 3 分钟内结束，100 个中的 99 个在 9 分钟内，最长的不超过 15 分钟。未完成的单元是"not reviewed"，不是通过：删除其输出文件。合并随后给出退出状态 3，并把该单元的文件排除在基线之外，下一次增量审计重读该单元。
- 流水线中，合并退出状态 3 时也保留报告和基线，并把作业显示为警告而不是通过。示例就是这样做的。

## 局限（Limits）

- 每个评审者完整读其单元，只以很小的工具预算读其他文件。需要远处系统知识的缺陷，只在威胁模型陈述了该不变式、或某个评审者写了指向另一文件的线索时才被发现。线索列在报告中，跨单元阶段解决它们之前不算确认。某条线索的位置 3 行之内有审计的某条发现项时不列出：该发现项就是答案。读其余线索：本模式的测量中，第二个评审者跟踪一次审计的线索时，约四分之一的线索给出缺陷。有 scope 时，线索可以点名 scope 之外的文件：没有单元读那个文件。
- 一个单元中的变更，可能造成未变更单元中的缺陷。增量审计不重读那个单元。Diff 审查模式在变更之时覆盖它，定期完整审计在之后覆盖它。
- Diff 审查模式的门禁检查 `known` id 是数据包列出过的。它不能检查候选与条目同根因：那是对评审者的指令。变更触及有已知发现项的代码时，读评论的关闭章节。
- 每个单元一遍，只找到重复多遍所找的一部分。
- 评审者不执行代码。发现项是带路径的源码主张，不是复现出的结果。
