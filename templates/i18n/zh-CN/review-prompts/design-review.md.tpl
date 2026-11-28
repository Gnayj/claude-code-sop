# Review (stage=design)

## 输入（上方已渲染为 drift 前言 + 注入的文件块）

- design_id: {{design_id}}
- task_card_path: {{task_card_path}}
- handoff_path: {{handoff_path}}
- triggers_hit: {{triggers_hit}}
- previous_round_id (if any): {{previous_round_id}}
- previous_round_resolved (if any):
```
{{previous_round_resolved_json}}
```
- applied_edits (if any):
```
{{applied_edits_json}}
```

## 必需输出（单个 JSON 对象，无散文，无代码围栏）

匹配 ccsop review 桥期望的 reviewer payload schema。最终 envelope 的 server-owned 字段由桥追加，
不要输出这些字段。

关键规则：
1. `verdict` 必须是以下之一：**`Go` | `Go-after-fixes` | `Rereview-after-fixes` | `No-Go`**（不是 `Pass` —— 那是 code 阶段）。
2. `verdict_factors` —— 全部 9 个字段必填。
3. 每个 `conclusion.target` 是 `file_line` 或 `missing_artifact`。
4. 每个 finding 按 `claude-code-sop-collaboration.md §9.D` 分级。

review 桥会在本 prompt 尾部自动追加 `[bridge-authoritative] Reviewer payload contract` 块。
该块与 parser 同源；若与上文冲突，以该块为准，此处不再复制 schema。

## 评审聚焦（design pre-review —— `claude-code-sop-collaboration.md §4.5`）

对照触发的 triggers（{{triggers_hit}}）检查 design：
1. scope / 非目标 / 验收 是否清晰且内部一致？
2. 外部接口 / schema / 权限 / 部署 / 数据迁移 改动是否安全且可逆？
3. 锁定决策（Q1-QN）是否自洽，是否有遗留的 unresolved open question？
4. 是否有 net-new 抽象 / 跨切面一致性 / 回滚方案？
5. `dev_mode`（`tdd` | `spec-tdd` | `spike`，SOP §4.A）是否匹配风险 —— 命中任一 §4.5 触发时必须使用 `spec-tdd` 并保留完整设计产物（不得绕过），行为场景/不变量/验证方式是否具体，`spike` 是否定义了明确时间盒与沉淀边界？

## Predicate

- `Go`：无 Critical，无 unresolved open design decision。
- `Go-after-fixes`：有问题但全部可机械修复（affected_major_sections_count ≤ {{design_mechanical_max_sections}}，!new_arch_concept，!interdependent_rc，!open_design_decision）。
- `Rereview-after-fixes`：有问题 且 上述任一机械边界被突破。
- `No-Go`：design 结构性错误；重新设计。

## 你的任务

读 design 文档 + 任务卡，对照 §4.5 triggers 评估，如实填充 verdict_factors，现在产出 reviewer payload JSON。

分支相关实施/review 读取项目 SOP §9.A 和活动任务 branch-contract；核验 canonical fetch/push 身份、路由/PR 目标、start/base/head SHA、merge-base/diff_spec/history、必需回流及实际合并证据。即使消费 prompt seed 被保留，driver 仍须提供这些输入。不按 main 或命名猜目标；缺失/改写基线是前置条件失败，不是 EXEMPT；旧版 fallback 保持同等证据。
