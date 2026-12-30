# 安全上下文（Security context）：<组织或仓库名>

<!--
本 skill 可选组织上下文文件（org-context.cjs）的模板。把它复制到仓库的
`.security-audit/context.md`，或用 `--org-context <file>` 把路径传给
unit-review/plan-units.cjs、diff-review/build-packet.cjs 和 unit-review/cross-unit.cjs。

每个 `## ` 节是一个主题。其标题下的 `Signals:` 行持有选中该主题的词，小写、用
`_` 表示断词：一个词匹配代码中以它开头的每个词。数据包获得其代码最常使用这些词的
主题，总计最多 2 KB。写下评审者无法从代码中读到的事实，每条附上要问的问题。本 skill
不读注释，没有 Signals: 行的主题不会被使用。

把下面的每个主题替换成你自己的，删掉不用的主题。
-->

## <你的代理或网关设置的值>（Values that your proxies or gateways set）
Signals: replace_me, replace_me_too
- <代理设置、覆盖或移除的头部或字段，以及它不这样做的请求。> 代码是否只在代理设置该值的路径上读取它？

## <承载身份的内部通道>（Internal channels that carry identity）
Signals: replace_me, replace_me_too
- <承载用户、租户或服务身份的内部调用、队列或元数据。> 信任较低的一方能否在任何路径上设置该值？

## <令牌与权限模型>（Token and permission model）
Signals: replace_me, replace_me_too
- <主体类型、资源范围，以及每条路由映射到权限的位置。> 代码是否检查映射为该路由和资源给出的权限？

## <共享系统的严重级别规则>（Severity rules for shared systems）
Signals: replace_me, replace_me_too
- <如何评价多于一个租户共享的进程或存储中的缺陷。> 结果会触及哪些租户？
