---
name: project-sop
description: 本仓库的 Codex / Antigravity 工作流 skill（ccsop）。当 Codex CLI 或 Antigravity CLI session 主推任务（design owner）或实现任务（implement owner）、需按项目交付 SOP 与 handoff 流程推进时使用 —— 功能开发、缺陷修复、review 等。
---

# Project SOP Skill（Codex / Antigravity）

ccsop 采纳仓库中 Codex CLI 与 Antigravity CLI 共用的 `.agents/skills/` **执行地图**。与其 Claude 侧同胞（`.claude` 插件 skill）一样，它指向一个已解析的规则根、**不内嵌规则正文**。

继续前只解析一次 `RULE_ROOT`：

- `docs/methodology/` 存在时使用它；
- 否则，仅当 `templates/docs-scaffold/methodology/` 存在（ccsop producer 源码 checkout）时，使用该
  受跟踪模板目录；
- 两者都不存在则停止并报告 scaffold 缺失。不得凭记忆或派生 `.agents` mirror 推断规则，也不得混用
  两个规则根。

设计原则：
1. `<RULE_ROOT>/project-delivery-sop.md` 是 SOP 规则的**唯一生效真源**。
2. `docs/records/current.md` 是活的状态断点 —— 先读它，交接时更新它。
3. 以不产生执行回撤为第一优先级。

Reviewer 优先级：使用下文任何默认对侧 reviewer 前，先读流程矩阵的覆盖规则。显式 DeepSeek 或 Gemini 选择独立于 owner，design/code/fix 均按该规则执行。

## 本 session 是什么角色？（流程矩阵）

`.codex-review/config.toml` 存在时读其 `[collaboration]`；若文件不存在，将两个 owner key 都视为缺失，
不得创建或猜测配置。规则见 `<RULE_ROOT>/claude-code-sop-collaboration.md` 的**流程矩阵**章节：

- `design_owner = "codex"`（Codex）或 `design_owner = "gemini"`（Antigravity）→ **本 CLI 承载主推 session。** 拥有需求澄清、design、任务卡、验收编排与 closeout。design pre-review 由**对侧**（Codex 对 `claude`，Gemini 对 `codex`，或显式 `deepseek`/`gemini`/`manual` 覆盖）执行 —— 若 review 桥已注册进当前宿主的 MCP 配置则走桥，否则由用户手动转发。
- `implement_owner = "codex"`（Codex）或 `implement_owner = "gemini"`（Antigravity）→ **本 CLI 承载 implement 段**（流程矩阵的拆分流程规则）：implement → 自测 → code review（对侧或显式覆盖）→ fix 循环 → ready-to-test，然后回报 §6 结构化结果 + 更新 `current.md`，交回主推 CLI。
- 两键都缺 → legacy 单 driver 模式；此时只按用户显式指令行动（通常作为 reviewer 或 reviewer-led fallback；见**模式**与**回退模式**章节）。
- 绝不自行切流程 / 角色 —— 由用户或配置选定（见**流程矩阵**）。

## 执行入口

1. **启动顺序**：读 `docs/records/current.md`（状态 + active 任务 + 锁定决策）；再读本模块专题文档；
   **进 implement / fix 前必须读完整任务卡**（`docs/plans/active/…`）。只在追历史时读 archive。
   检查 Codex skill host readiness 或 scaffold provenance 时，读 `references/host-contract.md`；
   不得凭记忆推断最低版本、roots 或 entry set。
2. **任务卡**：拆分流程是真接力 —— implement 卡就是跨 CLI 契约（见**流程矩阵**与**任务卡约定**章节）。不得扩 scope；
   遇阻塞暂停回报，不要绕开即兴发挥。
3. **结构化输出**（§6）：在 implement / fix / 交回时回报 `docsRead / sopChecks / filesInScope /
   filesChanged / testsRun / validationEvidence / handoffUpdated / commit / mode / flow /
   designReview / knownRisks / nextStep`。
4. **closeout 纪律**：closeout 属于 **design owner 的 session**。当那是本 session 时，按
   **分阶段执行**章节的 closeout 纪律执行（文档同步 → 单主题 commit → 卡归档 → `code-home:` 行）；
   否则止步于 ready-to-test + 交回。

## Review 桥（Codex 侧的 auto review）

仓库的 review 桥是 CLI 中立的（stdio MCP）。要在这里用 auto review，把同一个 server +
`--config .codex-review/config.toml` 注册进 Codex CLI 的 MCP 配置（`~/.codex/config.toml
[mcp_servers]`）。桥按 `[collaboration]` 派生每阶段的 reviewer（见**流程矩阵**章节 —— 对侧模型；fix review 继承
session 的 reviewer）。桥未注册时 review 为手动传递：用户转发 prompt/verdict。

## 规则章节地图

规则在 SOP 文档里 —— 按主题读原文，不在此复制：

| 主题 | 真源 |
|---|---|
| 需求 → 上线流程 / 开发模式（§4.A） / 清单 / 测试 SOP / closeout | `<RULE_ROOT>/project-delivery-sop.md` |
| 模式 / 流程矩阵 / 角色 / 评审框架 9.A–9.E / 输出契约 | `<RULE_ROOT>/claude-code-sop-collaboration.md` |
| 端到端流程 + 失败模式 + 回滚 | `<RULE_ROOT>/workflow-overview.md` |
| 模型分级与修改 | `../sop-tier/references/contract.md` |

任务启动或 review 前读取已解析规则根中的 `project-delivery-sop.md §9.A`：核验项目声明或既有路由、任务分支契约及实际 PR 基线；报告就绪状态/缺失事实，不推断 profile。技能只提供入口，不另存规则副本。
