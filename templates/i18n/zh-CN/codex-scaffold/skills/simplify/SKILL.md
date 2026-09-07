---
name: simplify
description: 按 ccsop 机器阈值判定当前改动，并检查复用、质量、效率与覆盖；显式调用时修复问题并重跑聚焦测试。
---

# Simplify

从 `references/contract.json` 读取机器值，从已解析的 project-delivery-sop.md §5.A/§9.A 读取分支、
基线与迁移规则；按 `../project-sop/SKILL.md` 解析规则根。

1. 读取活动任务精确的 `## Branch contract` / `branch-contract` block。schema 2 通过
   `base_ref_source`、`base_sha_source` 读取 `review-base-ref`、`review-base-sha`；核验九字段、
   实际工作树/PR 目标及 canonical 身份，按 §9.A 刷新目标事实并追加 history。
   缺失/非法 ref、detached HEAD、非 Git、未知 schema 或契约混装是前置条件失败，不能标 `EXEMPT`
   或静默回退 main。schema 1 可用于合法的既有 main 路由；旧非 main 路由按 §9.A 的固定状态和完整证据 fallback。
2. 取已核验 base SHA 与 HEAD 的 merge-base 计算 committed diff，加上 staged、unstaged、untracked，
   不重复计算同一段；只计允许的代码后缀。记录 base/head SHA、merge-base、diff_spec 与各段 add+delete。
3. 无允许代码或总数低于契约阈值：`EXEMPT`；否则 `TRIGGER`。
4. 从 reuse、quality、efficiency、coverage 四方面审查改动代码。
5. 明确调用 `$simplify` 或用户明确要求简化并修复时，只修改 scope 内文件，修复真实问题、
   复跑针对性测试并报告证据。隐式触发时只做诊断，编辑前先征求确认。

独立 counterpart review 仍是必需。跳过旧预筛不等于豁免；handoff 中记录固定
`legacy_target_skip_status` 和真实目标证据。
