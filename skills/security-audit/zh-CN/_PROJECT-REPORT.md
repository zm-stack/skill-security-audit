# 项目结构与 Skill 工作流报告

> **版本标注**：本报告描述上游 cloudflare/security-audit-skill 的 `ff8913c` 版本（"Ship the sparse-checkout fixture inside the skill so copy-installed tests pass (#246)"）。上游更新后应重新生成并更新此版本号，而非标注日期。
>
> 本文件是 zh-CN 层的说明性元文件（`_` 前缀），不是译文，不参与参照层的新鲜度跟踪。

## 一、Skill 工作流总览

### 定位

security-audit 是一个防御性的、源码优先的安全审计 skill：找出**违反真实信任边界**的漏洞，向所有者提供源码证据、安全的复现方法、优先级和最小有效修复。没有具体影响主体、资源或安全后果的候选不算已确认的发现项。它默认是指导模式，加载本身不授权运行完整审计。

### 四种运行模式

| 模式 | 触发 | 要点 |
|---|---|---|
| 指导模式 | 安全问题、专项审查、方法论、分诊 | 只读相关文档，不建目录、不写工件 |
| 完整审计 | 明确要求审计/渗透测试/全面审查/报告工件 | 单元评审（默认）或六阶段审计 |
| Diff 审查 | 审查单个变更（diff/分支/MR/PR） | 单 agent 有界只读遍历 + 门禁脚本 |
| 威胁模型草稿 | 要求为仓库写威胁模型 | 一次有界只读遍历，只写一个文件 |

### 工作流决策顺序（摘要）

1. 单个变更 → diff 审查；2. 安全问题/专项 → 指导模式；3. 完整审计 → 单元评审 + 第二次检查 + 跨单元阶段（有基线时增量审计 `--baseline --stale-only`）；4. 未决项点名外部仓库/依赖 → 跨单元第 2 轮；5. 代码存储会话/令牌/授权等 → 生命周期阶段；6. 高风险目标 → 第二轮单元评审；7. 多路由 → 入口点阶段；确认发现项 → 变体搜索；8. 有锁文件 → 依赖检查（唯一外发数据的步骤，须先征得同意）；9. 需要复现证据/覆盖台账/六阶段文件 → 六阶段审计。

### 单元评审流水线（默认完整审计，不执行代码）

```
advise.cjs（读仓库、估成本、给问题清单）
  → plan-units.cjs（把文件划成约 12 文件/单元，配攻击类与配套文档）
  → 每单元一个只读评审者（unit-review/instructions.md 提示词）
  → merge-units.cjs（合并为一份报告/发现项文件/基线）
  → 第二次检查（unit-review/verify.md：误报、严重级别、原语）
  → 跨单元阶段 round 1 / round 2（cross-unit.cjs；round 2 可读用户许可的外部仓库与依赖源）
  → 可选增强阶段（见下）
  → final-report.cjs（最终报告 + 供下次增量审计的基线）
```

可选增强阶段：生命周期、依赖检查（`deps/scan-deps.cjs`，OSV 公告 + 可达性）、依赖解析器、入口点、变体搜索（`unit-review/variant.md`）、链式步骤、历史透镜。合并脚本会在某步骤到期时打印 `next:`。

### 六阶段审计（需要复现证据/覆盖台账时）

1. **侦察**（映射源码、信任边界、初始覆盖台账）；2. **覆盖引导的猎捕波次**；3. **候选验证**（每条候选一个全新验证者）；4. **结构化输出**（`findings.json` 过两个验证器）；5. **独立记录验证**；6. **目标中立报告**。运行受档案（quick/standard/deep）、范围与预算闸门约束。

### 执行安全（所有模式适用）

目标代码只在提供四项控制（无外网、空环境、只读目标、资源上限）的 OS 级沙箱中运行；工具链命令前设各生态离线变量；目标中的符号链接先停下询问；使用虚构主体与夹具，不触碰在线服务。

## 二、目录与文件功能（zh-CN/ 与 zh-me/ 除外）

### 仓库根

| 路径 | 功能 |
|---|---|
| `README.md` | 项目总说明：skill 用法、安装、各模式入口 |
| `CONTRIBUTING.md` | 贡献指南：如何跑测试（四条命令）、合入标准 |
| `SECURITY.md` | 漏洞报告渠道（issue 或 GitHub 私密报告，非赏金项目） |
| `LICENSE` | 许可证 |
| `.github/` | CI（`workflows/tests.yml`）、字符检查（`check-chars.cjs`，拒绝不可见字符）、issue 表单与 PR 模板 |
| `.dockerignore` `.gitignore` `.gitattributes` | 构建/版本控制辅助配置 |

### skills/security-audit/ 顶层文档

| 文件 | 功能 |
|---|---|
| `SKILL.md` | 入口：模式选择、工作流决策表、执行安全、六阶段总纲 |
| `UNIT-REVIEW.md` | 单元评审完整规程（默认审计工作流）与 `Quick start` |
| `DIFF-REVIEW.md` | Diff 审查模式规程 |
| `THREAT-MODEL.md` | 威胁模型文件的格式、查找路径与约束力规则 |
| `DELEGATION.md` | 各 harness 的子 agent 委派路径（OMP 原生评审者等） |
| `ATTACK-CLASSES.md` | 攻击类总索引：按目标类型路由到各攻击类文档 |
| `HUNTING.md` | 六阶段猎捕方法与覆盖评审器波次 |
| `RECONNAISSANCE.md` | 六阶段侦察与覆盖台账单元定义 |
| `VALIDATION-AND-REPORTING.md` | 发现项契约、验证规则与 Phase 3-6 产出 |
| `AI-AND-LLM.md` | AI/LLM/agent 目标的攻击类 |
| `WEB-PROTOCOL-AND-AUTH.md` | HTTP/Web/身份目标的攻击类 |
| `CLIENT-SIDE.md` | 浏览器/客户端目标的攻击类 |
| `CLOUD-AND-DEPLOYMENT.md` | 云与部署（IAM、IaC、K8s、serverless）攻击类 |
| `SUPPLY-CHAIN-AND-RELEASE.md` | 供应链与发布攻击类 |
| `RESOURCE-EXHAUSTION-AND-AVAILABILITY.md` | 资源耗尽与可用性攻击类 |
| `DATA-ISOLATION-AND-LIFECYCLE.md` | 数据隔离与生命周期攻击类 |
| `MEMORY-SAFETY-AND-BINARY.md` | 内存安全与二进制目标攻击类 |
| `DESKTOP-MOBILE-AND-LOCAL-IPC.md` | 桌面/移动/本地 IPC 攻击类 |
| `PROTOCOLS-RPC-AND-MESSAGING.md` | 协议/RPC/消息攻击类 |
| `FRAMEWORK-DEFAULTS.md` | 常见框架的默认安全配置对照（Django、nginx 等） |
| `ORG-CONTEXT-TEMPLATE.md` | 组织上下文文件模板（`## Topic` + `Signals:`） |
| `prompt-parts.md` | 拼入 agent 提示词的共享部分（数据/秘密规则）；操作性文件，全库唯一性受测试看护 |

### skills/security-audit/ 顶层脚本与数据

| 文件 | 功能 |
|---|---|
| `advise.cjs` | 审计前咨询：读仓库、估 agent 数与耗时、列生命周期/历史透镜等建议 |
| `attack-classes.cjs` | 攻击类选择逻辑（评审者数据包配哪类） |
| `framework-defaults.cjs` | 框架默认配置数据的读取与匹配 |
| `org-context.cjs` | 组织上下文文件的主题选取（每包最多 2 KB） |
| `safe-git.cjs` | 隔离目标自身 git 配置的安全 git 封装 |
| `safe-open.cjs` | 统一的防符号链接跟随的安全打开辅助（无 `O_NOFOLLOW` 即拒绝） |
| `target-files.cjs` | 目标文件清单与身份检查（dev、ino、birth-time 跳过） |
| `validate-findings.cjs` | `findings.json` 验证器（含 1000 字段上限、重复键拒绝、行号上限） |
| `validate-coverage-ledger.cjs` | 覆盖台账验证器（单元/owner/工件共享规则） |
| `report-schema.json` | 最终报告记录的 JSON schema |
| `*.test.cjs` | 各脚本对应的测试（`node --test` 运行） |

### skills/security-audit/ 子目录

| 路径 | 功能 |
|---|---|
| `delegate/run-agents.cjs` | 启动/管理被委派的评审 agent（超时用 taskkill /T 等） |
| `delegate/omp-source.py` | Oh My Pi 的源码读取驱动 |
| `delegate/omp-audit-reader.md` | OMP 原生评审者的读取规程 |
| `deps/scan-deps.cjs` | 依赖检查：锁文件解析、OSV 公告、私有注册表判定 |
| `deps/parsers.cjs` | 各生态"解析不可信数据"的依赖清单 |
| `diff-review/build-packet.cjs` | Diff 审查数据包组装（含威胁模型查找） |
| `diff-review/gate.cjs` | Diff 审查门禁：检查评审产物、给判定 |
| `diff-review/instructions.md` `instructions.host.md` `verify.md` | 评审者提示词、宿主契约说明、第二次检查提示词 |
| `diff-review/review-schema.json` | Diff 审查回复的 schema |
| `diff-review/examples/` | CI 流水线接入示例（GitHub Actions、GitLab CI） |
| `unit-review/plan-units.cjs` | 单元划分与评审者数据包生成 |
| `unit-review/merge-units.cjs` | 合并各单元结果 |
| `unit-review/cross-unit.cjs` | 跨单元阶段、变体搜索、历史透镜、链式、依赖解析器、入口点的提示词生成 |
| `unit-review/final-report.cjs` | 最终报告与基线生成（支持 `--also` 合并多次运行） |
| `unit-review/*.md` | 各阶段 agent 提示词：`instructions`（单元评审）、`verify`（第二次检查）、`cross-unit`、`variant`、`chain`、`dep-parser`、`entry-group`、`entry-inventory`、`lifecycle-flow`、`lifecycle-inventory`、`candidate-rules`（候选规则） |
| `unit-review/examples/` | 单元评审的 CI 接入示例 |
| `examples/sparse-checkout/` | 稀疏检出覆盖夹具（`create-fixture.sh` 生成台账样例） |

### bench/（基准框架）

衡量 skill 改动对 diff 审查/完整审计效果的影响：已知漏洞变更的检出率、干净变更的误报率、时间/轮次/令牌成本。全部状态在未跟踪的 `.work/` 下；用例是对开源仓库单个变更的清单（`cases/`，按 intro/regress/added/fix/benign/added-fixed 六类）。

| 分组 | 脚本 | 功能 |
|---|---|---|
| 威胁模型 | `tm.py`、`history.py`、`steer.py` | 生成基准用威胁模型文件；从历史公告提取条目；测评审对威胁模型的遵循度 |
| 运行 | `run.py`、`runner.py`、`arms.py`、`live.py` | 跑各评审臂（arm=一种评审方式）；驱动单个无头 agent 会话并计量；在 upstream 最新提交上复核审计的严重发现项 |
| 用例 | `curate.py`、`derive.py`、`inject.py`、`assemble.py`、`caselib.py`、`nextadd.py` | 从已修复公告构造用例；从 regress 派生 added/added-fixed；构造"写给评审者的文本"注入用例；装配入 cases/ 并划分 split；用例清单格式与仓库缓存；增量审计用例 |
| 判分 | `judge.py`、`later.py`、`verify.py`、`check.py`、`graders.py` | 对照 ground truth 判分；用 upstream 后续提交检查未命中发现项；对已存结果跑第二次检查；抽样复核审计发现项；双判分器一致性 |
| 分析 | `report.py`、`show.py`、`misses.py`、`lenses.py`、`baseline.py` | 汇总表格；回放单个会话；漏检用例及其数据包；透镜覆盖检查；diff 基线（变更基点处的单元评审） |
| 自检 | `selfcheck.py`、`packcheck.py`、`packets.py`、`plans.py`、`pipelines.py`、`audit.py` | bench 脚本互检；提交前树检查；无会话构建数据包/计划；流水线示例演练（agent 用桩替代）；完整审计基准 |

另有 `bench/README.md`（693 行完整手册）、`bench/variants/`（评审臂变体的指令文件）、`bench/audit-variants/`（审计基准的变体构建脚本与文档）。

### containers/

在一次性容器中运行审计的 Docker/Podman 套件：`Dockerfile`（装 Node 22、git、skill，无凭证）、`run.sh`（运行入口）、`entrypoint.sh`、`README.md`（构建与使用说明，Windows 用 WSL2 里的 Docker）。
