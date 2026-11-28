# ccsop tier contract v2

- DeepSeek 通过独立 operator `[review.deepseek]` 配置；status 的 `review_deepseek` 展示 model/effort/context_window/max_tokens/timeout_seconds。没有 deepseek-review set-tier scope；现有 `review` scope 仍只控制 Codex。
- `claude-review` → `[review.claude] backend/model/effort`。
- `codex-review` → `[review.codex] model/effort`。
- `gemini-review` → `[review.gemini] backend/model/effort`（默认 `backend="cli"` 走 Antigravity 订阅，严禁静默回退付费 API；effort 域为 `""|low|medium|high|xhigh|max`；`cli_path`/`key_env`/`max_tokens`/`timeout_seconds`/`context_window` 为 operator-only）。
- `codex-dispatch` → `[implement] model/effort`（只控制 `codex_implement`）。
- `codex-default` → `[codex] default_model/default_effort`。
- Codex effort 值为 `""|minimal|low|medium|high|xhigh|max|ultra`；`max`、`ultra` 依赖具体模型，由 Codex host 在调用时校验实际 model/effort 组合。
- 升级插件并重连 bridge 后才选择 `ultra`；原有模型、档位和分工保持不变。`/sop-update` 同步项目内技能和说明；新版 bridge 已支持新值，但遵循旧技能的 agent 可能需要先同步。调用不兼容时显式报错，不自动降档。
- 回退旧 bundle 前，通过 set-tier 将上述三个 Codex scope 中所有 `ultra` 改为旧版支持值并确认 config 有效。已回退时，单个无效档位可在全量校验通过后修复；多个无效档位会零写拒绝，应临时恢复兼容 bridge 修复全部 scope，或恢复已验证的配置备份，不手写 TOML。
- schema=2 新增 `claude-implement` → `[implement.claude]` model/effort 与 shrink-only timeout/output/budget/ledger cap。
- backend/cli_path/version override/validation/additive globs/advisory apply/enabled（`claude-implement`）及 Gemini operator 键全部 operator-only，tool 拒绝。
- 当前宿主（Claude / Codex / Antigravity）session 自身模型/effort 用各自内置 `/model`。
- 空参和隐式触发只读；显式 set 必须调用 `ccsop_configure`。
- invalid config 的 status 返回 error/raw tiers；显式 set 仅在 whole-config 校验通过时修目标键，否则零写。
- schema=1 继续拒绝 `claude-implement`；schema=2 还要求 catalog 中真实存在 `claude_implement`。
