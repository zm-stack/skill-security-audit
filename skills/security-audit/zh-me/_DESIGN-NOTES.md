# 自用版设计笔记

**版本**：基于上游 `ff8913c`。**形态**：统一流水线的骨架，核心阶段借用上游脚本。
本文件是层内元文件，不随技能安装。

## 本版的文件

| 文件 | 性质 |
|---|---|
| `SKILL.md` | 入口骨架，新写 |
| `PIPELINE.md` | 统一流水线，新写 |
| `DELEGATION.md` | Claude Code 委派与路由表，新写，覆盖上游同名文档 |
| `THREAT-MODEL.md`、`ORG-CONTEXT-TEMPLATE.md` | zh-CN 译文原样 |
| `ATTACK-CLASSES.md`、10 篇领域文档、`FRAMEWORK-DEFAULTS.md` | 英文原样；脚本按文件名、精确标题和 `Signals:` 行解析它们 |

脚本、提示词模板和 schema 由安装器从英文树装入。`UNIT-REVIEW.md`、`DIFF-REVIEW.md` 和六阶段的三篇文档不随技能安装，仓库的 zh-CN 里有全译可查。

## 来源映射

| 骨架 | 来自上游的章节（zh-CN 有全译） |
|---|---|
| `SKILL.md` | `SKILL.md`：Choose a workflow、Operating modes、Universal execution safety、Use the organisation context file、Core principles、Anti-patterns |
| `PIPELINE.md` 审计列阶段 0-3、6 | `UNIT-REVIEW.md`：Quick start、Steps、In an agent session |
| `PIPELINE.md` 审计列阶段 4 | `UNIT-REVIEW.md`：Second check |
| `PIPELINE.md` 审计列阶段 5 与可选阶段 | `UNIT-REVIEW.md`：Cross-unit pass、Second unit pass、Entry-point pass、Variant search、History lens、Dependency check、Dependency parsers、Chain step |
| `PIPELINE.md` 增量审计与 Diff 列 | `UNIT-REVIEW.md`：Incremental audit、Use of the baseline in diff review mode；`DIFF-REVIEW.md`：Steps、Optional second check、Known findings |
| `DELEGATION.md` | `DELEGATION.md`：Ask the user first、The limits of each agent、Notes for each harness 的 Claude Code 一条；`UNIT-REVIEW.md`：Failures、Reviewer settings |
| `DELEGATION.md` 的模型档位、路由表、升降级规则 | 新增。上游对所有 agent 只用一个模型和一个力度 |

骨架里的命令逐字取自上游英文规程。`PIPELINE.md` 在基准里记录了 `SKILL.md`、`UNIT-REVIEW.md`、`DIFF-REVIEW.md`、`DELEGATION.md` 四个来源，任一变化安装器都会报它过时。

## 缩减清单

没有带入骨架的内容。需要时到 zh-CN 的对应章节对照，再决定是否补进骨架。

**上游 `SKILL.md`**

| 内容 | 何时需要 |
|---|---|
| 六阶段审计的准备、写入隔离、提升程序 | 做沙箱复现时 |
| 覆盖与先前运行、运行档位、成本预算 | 需要覆盖台账或预算闸门时 |
| 16 行的工作流成本表 | 成本现在由 `advise.cjs` 估算 |
| 平台术语 | 只在其他 harness 上有意义 |

**`UNIT-REVIEW.md`**

| 内容 | 何时需要 |
|---|---|
| 失败处理里各种原因的对策 | 重跑之后仍然失败时 |
| 评审者设置的实测数据 | 选择模型和推理力度时 |
| 评审者报告什么 | 想改评审者提示词的时候；规则在 `unit-review/instructions.md` 和 `candidate-rules.md` |
| 配套章节与框架默认值的选择规则 | 想调整数据包内容时；脚本自动完成 |
| 第二轮里抓取依赖源码的流程 | 未决条目要读依赖源码才能裁决时 |
| 局限 | 理解审计的盲区时 |
| 基线在 CI 中的保持 | 接入 CI 时，见 `unit-review/examples/` |

**`DIFF-REVIEW.md`**

| 内容 | 何时需要 |
|---|---|
| Diff 预算 | 大型变更评审不完整（退出码 4）时 |
| 门禁策略的选项表 | 调整阻断门槛或接入 CI 时 |
| 流水线安全与发布评论 | 接入 CI 时，见 `diff-review/examples/` |
| 嵌入既有评审者 | 让平台自带的评审者按本 skill 评审时 |

**其他**

| 内容 | 何时需要 |
|---|---|
| `DELEGATION.md` 里其他 harness 的注意事项和 `delegate/run-agents.cjs` | 换 harness，或没有子 agent 工具时 |
| `RECONNAISSANCE.md`、`HUNTING.md`、`VALIDATION-AND-REPORTING.md` | 需要覆盖台账、评审器波次、独立的最终记录验证时。对应的验证器仍随技能安装，本版不调用 |

## 路线图

| 功能 | 接入点 | 现状 | 设计要点 |
|---|---|---|---|
| 并行 | 路由表的并发上限 | 按阶段配置，默认 4 | 后续加批次断点续跑、速率限制退避、耗时记录 |
| 动态更换模型与推理强度 | 路由表与升降级规则 | 按阶段选档位，失败换强档重跑，`high` 及以上的检查用强档 | 后续按单元难度分档，例如认证、加密、解析器的单元用强档。`merge-units.cjs` 只记录一个模型和力度，分档时要在报告里另行说明 |
| 沙箱复现 | 审计列阶段 5 之后的新阶段 | 未实现 | 对第二次检查确认的 `high` 及以上发现项，在四项控制齐备的沙箱里做有界复现。需要容器运行方式、复现提示词、结果并入报告的办法 |
| 修复 | 阶段 7 | 未实现 | 仅在用户明确要求时启动，输入是已确认的发现项。在独立分支或工作树上写最小补丁，每个补丁经用户批准 |
| 回归测试 | 阶段 8 | 未实现 | 每个补丁配一个测试，修复前失败、修复后通过，在沙箱里运行 |
| 二进制挖掘 | 可选阶段 | 未实现；领域文档只有源码层面的攻击类 | 目标含二进制时加入，复用 reverse-engineering skill 做分诊、反编译阅读、fuzzing 与 sanitizer、补丁对比。`MEMORY-SAFETY-AND-BINARY.md` 的正文可以改写，标题和 `Signals:` 行不能动 |

## 冒烟测试的发现

在一个含已知缺陷的小仓库上，从安装目录把两列各跑了一遍：审计列找出 7 条发现项，预埋的缺陷全部命中，第二次检查全部确认；Diff 列找出变更引入的反射型 XSS。三个与这个环境有关的事实：

- **回复的送达会转义字符。** 子 agent 的回复经任务通知送达时，`<` 和 `>` 变成 HTML 实体。骨架要求写入前还原。让子 agent 自己写结果文件可以一并消除这个问题，代价是评审者获得写权限。
- **评审者没有搜索工具。** 这个环境的子 agent 只有按路径读文件的工具，而固定提示词禁止 shell，所以评审者查不了调用方和同类代码，两个评审者都主动报告了这一点。三个选择：接受它，线索和未决项会变多；放行只读的 shell 搜索，偏离上游"评审者无 shell"的规则；或者提供一个只读的搜索小脚本供评审者调用。
- **跨单元第 1 轮是默认步骤。** 即使没有线索，它也会处理评审者笔记里舍弃的候选，不运行时最终报告把它记为缺口。

未在冒烟测试中运行的可选阶段：生命周期、入口点、依赖检查、依赖解析器、历史透镜、变体搜索、链式步骤、第二轮单元评审、增量审计与 `--also` 合并。它们的命令逐字取自上游规程。

## 写文档的硬约束

上游的测试和 CI 会扫到 zh-me：

- 不把 `unit-review/candidate-rules.md` 和 `prompt-parts.md` 的英文句子抄进别的文件。
- 任何 `.md` 不能把 `critical`、`high`、`medium`、`low` 四个词用竖线依次连成一串，上游测试把它当作提示词里的等级列表。写等级时用列表，描述这条约束时也不要写出那一串。
- 不含零宽字符和双向控制字符。

改完文档后在仓库根目录运行：

```bash
node --test skills/security-audit/attack-classes.test.cjs
node .github/check-chars.cjs
node skills/security-audit/zh-me/install.cjs
```

## 跟进上游

```bash
git fetch upstream && git merge upstream/main && git push origin main
node skills/security-audit/zh-me/install.cjs
```

安装器报告两层的过时文件。zh-CN 过时：按新英文重译，再 `--record zh-CN/<文件>`。zh-me 过时：对照新的 zh-CN 把改动移植进骨架，再 `--record <文件>`。新增的个人文件用 `--record <文件> --from <上游文件>...` 指定来源；`_` 前缀的文件是元文件，不安装也不计新鲜度。
