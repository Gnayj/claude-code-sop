# ccsop flow contract v2

- Claude 命令入口（`/sop-flow`）只接受 `claude+claude` / `claude+codex` / `claude+gemini`。
- Codex skill 入口（`$sop-flow`）只接受 `codex+codex` / `codex+claude` / `codex+gemini`。
- Antigravity skill 入口（`/sop-flow`）只接受 `gemini+gemini` / `gemini+codex` / `gemini+claude`；若宿主身份无法唯一判定则只读零写拒绝。
- 空参和隐式触发只读；显式 set 必须调用 `ccsop_configure`。
- tool 缺失、旧 bridge 或未重启：零写并提示 `/mcp` 重连/重启。
- invalid config 的 status 返回 error/raw owners；显式 set 仅在 whole-config 校验通过时修目标键，否则零写。
- schema=1 保持 Phase 1：`codex+claude` delivery 为 `manual relay`，flow/Codex/Gemini tier 仍可用。
- schema=2 且 bridge catalog 含 `claude_implement` 时，`codex+claude` 可使用 proposal adapter；flow 永不自动 enable。
- implement owner 变化会原子强制 `[implement.claude].enabled=false`；重新 enable 只能由 operator 在 agent session 外完成。
- flow/tier action 禁止 shell 或手改 TOML fallback；schema 迁移/回滚只调用 server-fixed action。
- reviewer 可选 codex|claude|manual|deepseek|gemini。未显式覆盖时 gemini owner 默认对侧 reviewer 为 codex；manual/deepseek/gemini 显式覆盖所有阶段（含旧 fix），撤销覆盖后按 code 阶段重新派生，切换保留审计。
- 独立的 operator TOML 入口支持 [review].provider 与 [review.deepseek]；status 展示 review_deepseek 与 review_gemini，flow/tier 写入保留它们。
