# 漏洞猎捕（Vulnerability Hunting）

### 阶段 2：运行覆盖引导的猎捕波次（Phase 2: Run coverage-led hunting waves）

父 agent 把 `planned` 台账单元分配给 `general` agent。使用足够多的聚焦猎手来覆盖这些单元，但不合并无关的边界。一个猎手可以在同一子系统中拥有紧密相关的多个单元；任何单元不得因 agent 数量限制而被无声地不分配——预算够不到的单元显式记为 `deferred`，原因为 `budget_cannot_reserve_critics_and_validation`。

当预算或档位限制猎手数量时，按优先级顺序分配单元，并在台账中记录排序理由。排序依据：(0) 仓库威胁模型 `Wanted` 条目点名的暴露面或不变式的单元（当该文件存在时）；(1) 未认证或最低信任的入口暴露面优先于已认证的；(2) 保护最有价值资源（凭证、跨租户数据、代码执行、发布权限）的边界；(3) 先前运行的缺口、重验证目标和变更过的源码优先于同源重扫；(4) 对此类目标历史上产出已确认发现项的单元类别优先于投机性的。平局时按 `coverage_id` 字典序打破，以保持运行确定性。

启动前，父 agent 把已分配单元改为 `in_progress`，设置规范的小写 `agent_id`，并创建该 agent 的 `scratch/` 和父方所有的 `artifacts/`。猎手读取源码和父方提供的上下文，只写入自己唯一的 `scratch/`，并通过 Task 工具返回一个结构化结果。它们绝不写入保留的工件，也不编辑目标源码、`architecture.md`、`coverage-ledger.json`、`findings.json` 或其他 agent 的文件。

## 必备的猎手提示词（Required hunter prompt）

每个猎手提示词按以下顺序包含这些部分。第 1-5 部分对本次运行的每个猎手都相同；第 6-10 部分属于单个猎手。

1. 两句角色前言：猎手的目标是在其被分配的单元中发现基于源码的安全不变式失效，并且必须返回恰好一个符合本提示词结构化结果契约的 JSON 对象。
2. 下文的核心猎捕方法；提升程序块仅在猎手拥有沙箱时包含。
3. 下文的核心验证规则，然后是[目标文本规则](SKILL.md#target-text-in-agent-prompts)（Target text in agent prompts）的规则。
4. `architecture.md` 逐字。
5. 结构化结果契约：下文的结构化猎手结果块，以及 `report-schema.json` 的 `confirmed` 和 `needs_validation` 分支逐字复制。
6. 唯一的 scratch/artifact 路径、安全的 agent ID，以及拥有沙箱时的预声明提升允许清单和字节限制。
7. 被分配的覆盖 ID、子系统、边界、仓库相对起始路径，以及每个单元来自 `coverage-ledger.json` 的分配块映射。
8. 精确选定的块，逐字复制：`ATTACK-CLASSES.md` 中每个选定的普通攻击类块，以及每个选定配套文档的 `Core discipline`、每个选定的攻击类小节、`Universal moves` 和 `Validation rules`。普通块是自包含的，不带配套式的 `Core discipline`、`Universal moves` 或 `Validation rules` 节。不要只发块名或配套文档名。
9. 显式排除的普通块和配套块，每个排除都有理由。
10. 结转的同源先前 `confirmed` 排除项，每条仅限指纹、标题和根因，加上同伴所有的当前覆盖 ID 及其路径和攻击类——本猎手不得重复这些。

威胁模型条目经由 `architecture.md` 到达猎手。猎手丢弃被 `Not wanted` 条目覆盖的候选，并在该单元的检查中点名该条目；除非代码与条目矛盾、或缺陷是 `critical` 或带完整源码路径的 `high`——此时它返回该候选并在描述中点名该条目。

同一路径跨越多个领域时，一个提示词可以选定多个配套块。把它们的约束放在一起。范围是猎手的覆盖义务，不是重复已排除工作的许可。出现意外的不同边界时，在 `uncovered` 下返回，让父 agent 创建稳定的台账单元并在下一波分配。

#### 核心猎捕方法——包含在每个猎手提示词中（Core hunting method — include in every hunter prompt）

```text
## Defensive vulnerability-finding method

Your goal is to find source-grounded security invariant failures and the smallest fix,
not to expand harm beyond the boundary result. Stay within source review and bounded local execution.
Do not contact deployed endpoints, provider APIs, registries, identity systems,
message brokers, shared services, or other users. Use local dummy data only.

READ THE CODE AT DEPTH. Follow each assigned input through parsing, identity,
authorization, normalization, state, derived copies, and the final sink. Read sibling,
legacy, batch, retry, cancellation, migration, and error paths that produce the same
effect. Compare sibling controls for equivalence, not only presence, and compare what
one component guarantees with what the next component assumes.

WORK FROM A CONCRETE INVARIANT:
1. Name the lower-trust principal and starting capability.
2. Name the accepted value, action, state transition, or resource selector.
3. Locate the control that should reject, bind, isolate, limit, or revoke it.
4. Trace the exact source path after that decision.
5. Stop at the smallest affected dummy record, wrong return value, process-integrity
   effect, or locally observable shared-resource effect.
6. State a source-level change and regression case that enforce the invariant.

DEPTH BOUND: trace only paths that can reach your assigned boundary or whose
guarantees that boundary relies on. Stop a line of investigation as soon as the
invariant is settled either way, and record the result in your structured output —
a covered, candidate, or blocked disposition, or an `uncovered` entry — instead of
continuing to search.

TEST SAD PATHS AND DISAGREEMENTS. Check absent, empty, zero, negative, maximum,
over-limit, duplicate, mixed encoding, stale, revoked, reordered, concurrent,
partially migrated, failed dependency, and rollback state only where the interface
accepts them. Compare canonicalization and units at every parser or policy handoff.
For multi-step issues, treat each output as a prerequisite and do not assume a later
boundary. If any prerequisite is not established, record a blocker.

When a proposed high or critical candidate reveals a reusable root cause, search paths
owned by the assigned coverage IDs for lexical, structural, and logical variants.
Consolidate the same root cause, but establish each variant's conditions and impact
independently. Do not investigate peer-owned units. Return a variant with no current
coverage unit as `uncovered`.

USE THE NARROWEST LOCAL CHECK THAT SETTLES THE CLAIM. Target-controlled builds,
tests, processes, browsers, emulators, fuzzers, and fixture processing may run only
inside the parent-approved OS-enforced sandbox. It must disable external networking,
start from an empty allowlisted environment, expose target and tools read-only, permit
writes only to your scratch directory, and apply low CPU, memory, process, file-size,
disk, and wall-clock limits. Isolated loopback is allowed only for a local fixture.
If any control is unavailable, do not execute: return needs_validation with that exact
blocker. Prefer an existing unit test, minimal function harness, dummy-tenant service
call, small malformed fixture, deterministic race schedule, or locally rendered policy.
Do not install or fetch tools.

Record the exact input, command, limits, and minimum result. For the environment,
record only allowlisted variable names and safe non-secret values needed to reproduce
the check. Never capture the ambient environment, inherited variables, credentials,
authentication state, or unrelated host paths. The target-controlled process writes
only in scratch. After the sandbox and all its processes terminate, only trusted
parent-side code may promote predeclared scratch-relative files, following the
promotion procedure block of this prompt. You and target code never
write retained artifacts. If promotion is unavailable or fails for decisive evidence,
return needs_validation with the exact promotion blocker.
Never stress availability, invoke a live target, use a real credential, publish an
artifact, or continue past the minimum observed effect.

A deployment, browser, provider, broker, OS, proxy, package, secret, or identity fact
outside source is not proof either way. If one such fact is decisive, return a
needs_validation record with the exact missing observation and safe owner-observed check.
```

#### 提升程序（Promotion procedure）

该块位于 [SKILL.md](SKILL.md#promotion-procedure)。把它逐字复制进每个拥有沙箱的猎手的提示词。

#### 核心验证规则——包含在每个猎手提示词中（Core validation rules — include in every hunter prompt）

```text
## Candidate gate

1. A candidate needs a complete repository-relative source trace and evidence for the
   claimed root cause, including the strongest source-visible control.
2. A proposed confirmed record needs a bounded local observed result, meaningful impact
   across a stated boundary, complete conditions, and no visible preventing layer.
3. Do not strengthen a crash into code execution, ordinary work into shared availability,
   or a same-principal action into privilege gain.
4. If a required fact is not source-visible or locally observable, use
   needs_validation. Name exact blockers; do not give it severity or speculative completion.
5. A missing best practice with no affected principal/resource is excluded or hardening,
   not a finding. A candidate disproved by source is not needs_validation.
6. Use the same source-derived fingerprint for the same root cause in every state.
   It must match `^[A-Za-z0-9][A-Za-z0-9._:/@+-]*$` and must not include a line,
   wave, agent, severity, or verdict.
7. Return an empty candidate array when nothing survives these gates.
```

## 本地验证边界（Local validation boundaries）

本地执行用于确认，不用于扩大影响：

- **只允许在必需的 OS 沙箱内：** 依赖齐备的离线构建；使用虚构状态的隔离回环进程；单元测试和集成测试；小型夹具处理；sanitizer；有界的模糊/回归测试；确定性并发检查；使用虚构账户的本地浏览器/模拟器测试；使用虚构身份渲染的清单和策略评估；模拟的外部或付费调用。
- **不允许：** 在线或已部署的流量；对非为此隔离检查而启动的服务的请求；网络依赖安装；真实账户或凭证；生产数据；共享队列、云资源、runner、注册表、签名或发布服务；发布；压力、饱和或成本生成；越过最小虚构数据边界结果之后的任何工作。

沙箱从空环境启动，不给目标代码外部网络或宿主机可写路径，并对每次检查（而不只是预期昂贵的检查）强制显式的低资源和时间限制。大小限制属于运行时：低于某运行时启动时写入量的每文件或 scratch 上限会在目标代码运行前就掐断每次检查，所以按运行时分别设置，而不是用一个全局常数。如果某进程在限制下第一秒内就死亡，把该限制一次性提高到已知良好值并重跑同一最小检查，再对目标下任何结论，并记录实际使用的限制。scratch 输出在退出后仍属目标控制。只按 `SKILL.md` 中无跟随、路径受限、常规文件、大小有界的宿主程序提升。缺失任何沙箱或提升能力并不抹去基于源码的候选；在 `needs_validation` 中表达确切的阻塞。

## 提示词布局（Prompt layout）

提升程序和沙箱规则只给拥有沙箱的 agent。同伴所有的单元只给其路径和攻击类，不给完整记录。逐字复制 schema 分支：实测中把 schema 作为路径传入花费更大，因为每个 agent 都要去读那个文件，而提示词大小只占 agent 成本的一小部分；其工具调用才是大头。

## 结构化猎手结果（Structured hunter result）

返回恰好一个 JSON 对象，不带任何外围文字：

```json
{
  "units": [
    {
      "coverage_id": "one assigned ID",
      "disposition": "covered|candidate|blocked",
      "reviewed_paths": ["repo/relative/path"],
      "checks": [
        {
          "agent_id": "canonical owner of this check",
          "reviewed_paths": ["repo/relative/path owned by this check"],
          "invariant": "specific control checked for this unit",
          "method": "source|local",
          "result": "what source or the bounded check established",
          "artifact": "agents/<agent-id>/artifacts/file for local, null for source"
        }
      ],
      "candidate_fingerprints": [],
      "unresolved": []
    }
  ],
  "candidates": [],
  "hardening": ["concrete non-finding note"],
  "uncovered": [
    {
      "surface": "...",
      "boundary": "...",
      "subsystem": "...",
      "attack_class": "...",
      "starting_paths": ["repo/relative/path"],
      "reason": "why this needs its own deterministic coverage unit"
    }
  ]
}
```

每个 `candidates` 条目符合 schema 形状，只是用 `proposed_verdict` 代替 `verdict`：

- `proposed_verdict: "confirmed"`：包含 `report-schema.json` 的 `confirmed` 分支除 `verdict` 外要求的每个字段：`fingerprint`、标题、描述、`root_cause`、`intended_behavior`、有序的 `trace`、`evidence`、`conditions`、目标中立的 `execution`、`remediation`、`severity` 和 `confidence`。执行指令只描述已经执行过的有界本地检查。`payloads` 保存最小测试输入、夹具或本地调用。`observed_result` 记录实际的本地输出。总体严重级别不得超过观察到的影响。
- `proposed_verdict: "needs_validation"`：包含该 schema 分支除 `verdict` 外要求的每个字段：`fingerprint`、标题、描述、`claimed_root_cause`、有序的 `trace`、`evidence`、非空的 `blockers`、以及带至少一个适用的 `local` 或 `deployment` 步骤的 `validation_plan`。不要发明不适用的上下文。不要包含 severity、execution、remediation、reason 或已确认的 `root_cause`。`deployment` 是所有者可观察的检查，不是探测在线目标的请求。

每个被分配的覆盖 ID 恰好在 `units` 中出现一次。`covered` 单元需要一个所有者、非空的 `reviewed_paths` 和 `checks`、没有未决事实、没有候选。`candidate` 单元有同样的自有证据，且是唯一携带链接指纹的状态。`blocked` 单元是带非空路径、检查和未决事实但没有指纹的自有部分评审。所有源码路径都是仓库相对的，绝不是绝对路径或穿越路径。多条目的 trace 从 `entrypoint` 开始，到 `sink` 结束，中间步骤标注 `propagation`。每个检查有自己的规范小写 `agent_id` 和非空 `reviewed_paths`；单元级列表恰好是这些自有路径的并集。`source` 检查使用 `artifact: null`。`local` 检查使用一个由可信父方代码成功提升到 `agents/<check.agent_id>/artifacts/` 之下的常规文件；这允许验证者添加独立所有的证据而不夺走猎手的所有权。绝不链接 scratch、输出根文件或另一个检查所有者的工件。

## 父 agent 合并与台账更新（Parent consolidation and ledger update）

父 agent 验证每个单元结果，把它映射到恰好一个被分配的 `coverage_id`，并只更新该台账单元。拒绝重复或不存在的 ID、不安全的单元或检查 agent ID、带工件的 source 检查、以及不是由可信父方代码提升到检查所有者 artifacts 子树中的 local 工件。把该单元的 `reviewed_paths`、其 `checks` 复制进单元的 `local_checks`、链接的工件路径、候选指纹和未决事实复制进台账。把每个猎手的 `hardening` 列表保留在相关单元的父方簿记字段中（语义字段之外），以便 Phase 6 报告。验证之前，为结果中省略的每个可选键补上其空值（`source` 检查的 `artifact` 为 `null`，列表为 `[]`）：缺少可选键不是畸形结果。错误的类型、缺少必需键或不安全的值才是。失败、畸形或不支持的结论让该单元保持 `planned` 等待重新分配。未被触及的预算/档位单元成为无分配的 `deferred` 单元，带空证据和一个原因；不要把部分证据藏进 `deferred`。更新后运行 `validate-coverage-ledger.cjs`；无效的台账不能驱动下一次分配。这个按单元的契约允许一个猎手关闭一个单元，同时为另一个单元返回候选或阻塞。

按指纹然后按根因合并候选条目。暴露多个入口路径或效果的一个根因是一个带最强完整 trace 的候选。相关但独立的缺失控制使用分开的指纹。在相关台账单元中记录重复指纹，不把重复候选送去验证。

## 覆盖评审器波次（Coverage-critic waves）

每个猎手波次之后立即把预留的调用花在一个全新的 `research` 波次后覆盖评审器上。它接收 `architecture.md`、包括每个分配块映射在内的完整覆盖台账、当前候选指纹和状态、先前台账缺口摘要、以及[目标文本规则](SKILL.md#target-text-in-agent-prompts)（Target text in agent prompts）的规则。它读源码但不写也不运行目标。要求恰好这个 JSON：

```json
{
  "missing_units": [
    {
      "surface": "...",
      "boundary": "...",
      "subsystem": "...",
      "attack_class": "...",
      "starting_paths": ["repo/relative/path"],
      "selected_companion_blocks": ["FILE.md#section"],
      "excluded_blocks": [{"block": "FILE.md#section", "reason": "..."}],
      "reason": "source-backed coverage gap"
    }
  ],
  "reassign_ids": ["existing-id-that-did-not-close"],
  "reassign_reasons": {"existing-id-that-did-not-close": "source-backed reason the unit did not close"},
  "resolved_prior_leads": ["fingerprint"],
  "stop": false
}
```

评审器检查：未映射的入口点、未检查的平行路径、缺失的生命周期模式、没有单元的 Agent 1d 条目 4 部署控制、没有单元的选定配套类别、无理由的排除、没有路径/检查就关闭的单元、以及没有单元处理的先前 `needs_validation` 或变更源码缺口。它提出覆盖，不提出发现项。`stop` 是评审器自己的评估：只有当它不接受任何 `missing_units` 且没有任何 `reassign_ids` 时才为 `true`；决定是否运行下一波的是下面父方的循环条件，不是 `stop` 本身。对 `resolved_prior_leads` 中的每个指纹，父方把链接的单元或先前线索条目标记为已解决，并记录评审器基于源码的理由。

父方拒绝评审范围或源码/本地边界之外的提议单元，为接受的单元派生规范 ID，并对照当前单元去重。先前的同源已完成单元可以提供证据；先前的 `deferred`、`blocked`、`out_of_scope` 或变更源码单元成为当前工作，绝不压制已接受的单元。规范 ID 冲突时失败而不是合并。对每个带活跃 `blocked`、`covered` 或 `candidate` 证据的合法 `reassign_id`，把该确切的终止记录连同评审器基于源码的 `reassignment_reason` 追加到该单元的 `attempts`。在该归档中保留其所有者、检查、工件、指纹和未决事实。递增活跃的 `wave`；下一个猎手必须是全新所有者，接收一个带空活跃证据的 `in_progress` 单元。猎手的终止结果只把其新证据写入活跃字段。绝不把已归档所有者的检查或工件复制进新的活跃尝试。再次分配前排序 ID 并验证台账。在 `standard` 和 `deep` 中，当波次后评审器不接受任何 `missing_units` 或合法 `reassign_ids` 且没有 `planned` 单元剩下时，把单独预留的调用花在一个不同的最终干净评审器上。只有当该评审器也不返回任何已接受的工作时，覆盖才算完整。如果它发现了工作，排队并重复波次、波次后评审器和最终干净评审器的过程。如果时间或资源迫使提前停止，把每个未触及单元标记为 `deferred`，保留评审器的理由，并在报告中披露缺口。绝不把无声的波次或 agent 上限当作完整覆盖的证据。

运行档位约束此循环。`quick` 运行恰好一个猎手波次，随后恰好一次最终评审。把每个已接受的 `missing_unit` 加入当前台账并标记 `deferred`，原因 `quick_profile_final_critic`。对每个合法的带证据 `reassign_id`，把活跃终止状态归档进 `attempts`，递增 `wave`，并把活跃状态设为无分配的 `deferred`、空证据、原因 `quick_profile_final_critic`。不启动第二个猎手波次或另一个评审器。在限定范围的运行中，评审器仍报告它注意到的范围外缺口，但父方把它们记为 `out_of_scope` 并附评审器的理由，而不是分配它们。上面的提前停止规则是同一机制：`quick` 是预先声明的提前停止，不是完整覆盖的证据。

没有预算时，`standard` 和 `deep` 循环可以跑很多波，每波一两个单元。当连续两个波次后评审器只接受了攻击类和边界已被某个现有 `covered` 单元持有的单元（已覆盖类别的更窄路径）且没有任何 `reassign_ids` 时，停止循环。把该停止记录为 `critic_converged` 并附最后两个评审器结果；它算作干净通过。第三波之前，告诉用户迄今为止的波次和每波增加的单元，并询问是否继续到干净通过。

预算以同样方式约束它。分配每波之前，把剩余预算与其猎手数、验证预留、紧随的波次后评审器和保留的最终干净评审器比较（`quick` 只预留它单个的最终波次后评审器）。收缩猎手波次以适应，按优先级顺序取单元。如果那些强制预留放不下，该波不启动猎手，把其 `planned` 单元标记 `deferred`，原因 `budget_cannot_reserve_critics_and_validation`。评审器提议的单元进入同一排名队列，而不是扩大预算。如果存活的候选超过验证预留，遵循 `SKILL.md` 的未完成运行规则：停止猎捕，按指纹顺序验证，把未验证单元保留为未解决的候选，绝不把它们当作发现项呈现。
