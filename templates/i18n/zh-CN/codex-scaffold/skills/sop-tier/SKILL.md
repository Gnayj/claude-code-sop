---
name: sop-tier
description: 在 Codex 或 Antigravity 会话中查看或显式设置 ccsop 消费的评审（Codex/Claude/Gemini）与 Codex 派工/默认模型及 effort 档位。
---

# SOP Tier

先读 `references/contract.md`。

- 空参数或隐式触发为只读：调用 `ccsop_configure action=status`。
- schema 1 合法 scope 为 `claude-review`、`codex-review`、`gemini-review`、`codex-dispatch` 与 `codex-default`；schema 2 额外开放 `claude-implement`。
- 显式修改前先读 status，要求 `contract_version=2` 与 `observed_schema=1|2`，再带 status sha 与所选 scope 文档字段调用 `ccsop_configure action=set-tier`。
- 若 status 返回 `config_valid=false`，展示校验错误与原始 tiers；仅当整份配置通过校验时允许修复目标键，否则零写拒绝。指引 `/sop-update` 或 `.ccsop/backups/config/<sha256>.toml`，禁止手工改 TOML。
- Codex effort：`""|minimal|low|medium|high|xhigh|max|ultra`（`max`/`ultra` 依赖具体模型，由 Codex host 调用时校验）。
- Claude review effort：`""|low|medium|high|xhigh|max`；backend 为 `api|cli`。
- Gemini review effort：`""|low|medium|high|xhigh|max`；backend 为 `cli|api`（默认 `cli` 订阅，绝不静默回退付费 API）。`cli_path`、`key_env`、`max_tokens`、`timeout_seconds` 与 `context_window` 为 operator-only，须拒绝。
- `claude-implement` 要求 schema 2 且实时存在 `claude_implement` 工具；接受 model/effort 与 shrink-only 上限，拒绝 operator-only 字段。
- `codex-dispatch` 只控制 `codex_implement`，当前 Codex 或 Antigravity 会话模型使用各自内置 `/model`。
- 拒绝其余 scope；工具缺失/旧版/未重启时零写并指引重连 `/mcp`，禁止手改 TOML/shell 回退。
- 选中时只读展示 `review_deepseek` 与 `review_gemini`；DeepSeek operator 配置独立，现有 `codex-review` 仍仅控制 Codex。
