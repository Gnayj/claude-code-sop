---
name: sop-flow
description: "查看或显式设置 Codex 主推（codex+*）或 Antigravity/Gemini 主推（gemini+*）的常驻 ccsop 流程。"
---

# SOP Flow

先读 `references/contract.md`。

- 空参数或隐式触发为只读：调用 `ccsop_configure`（`action=status`），展示当前 owner/reviewer 与当前宿主的合法选项。
- **确定性宿主写权限门禁（按设计主导方三宿主对称）**：
  - 在 **Codex CLI** 会话（`$sop-flow`）中：仅显式 `codex+codex`、`codex+claude` 或 `codex+gemini` 允许写入；零写拒绝 `claude+*`（指引至 Claude `/sop-flow`）和 `gemini+*`（指引至 Antigravity `/sop-flow`）。
  - 在 **Antigravity CLI** 会话（`/sop-flow`）中：仅显式 `gemini+gemini`、`gemini+codex` 或 `gemini+claude` 允许写入；零写拒绝 `claude+*`（指引至 Claude `/sop-flow`）和 `codex+*`（指引至 Codex `$sop-flow`）。
  - 若当前宿主身份无法唯一判定，保持只读（`action=status`），报告歧义并执行零写入。
- 写入前先读 status，要求 `contract_version=2` 且 `observed_schema=1|2`，再调用 `ccsop_configure`（`action=set-flow`、`expected_config_sha256=<status after_sha256>` 及目标 flow）。
- 若 status 返回 `config_valid=false`，展示校验错误与原始 owner。合法显式 set 仅在最终整份配置通过校验时修复 owner 键，否则零写拒绝；指引通过 `/sop-update` 或已验证的 `.ccsop/backups/config/<sha256>.toml` 恢复，禁止手工改 TOML。
- schema=1 下报 `codex+claude` 为 `delivery=manual relay` 并提示 `/sop-update`。
- schema=2 下 `codex+claude` 要求实时工具目录存在 `claude_implement`，报告 status 中的 readiness/validation/apply 策略，并说明切 flow 永不自动启用 writer；仅 operator 可在 agent session 外修改 `enabled=false`。
- implement owner 变更时展示 server 返回的 `safety_disable=true` 与强制 `[implement.claude].enabled=false`。
- 工具缺失、旧版或桥未重启时零写并提示重连/重启 `/mcp`（或新开会话），禁止手改 TOML 或 shell fallback。
- 展示 status 中的 `review_provider`、`review_deepseek` 与 `review_gemini`；按参考契约处理 DeepSeek/Gemini 覆盖而非一律显示对侧模型。
