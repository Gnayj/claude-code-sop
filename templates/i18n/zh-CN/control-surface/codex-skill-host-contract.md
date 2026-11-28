# ccsop Codex skill / 跨宿主契约 v1

- 最低 Codex CLI：`0.145.0-alpha.2`（按标准 semver prerelease 排序）。
- canonical / legacy roots：`.agents/skills` / `.codex/skills`。
- 必须存在的五个 discoverable entries：`project-sop`, `handoff`, `simplify`, `sop-flow`, `sop-tier`。
- 低于最低版本、缺失或无法解析的 host：保留现有 bytes/pointer，禁止创建 canonical duplicate。
- legacy migration 仅限 pristine provenance；回滚入口：`--rollback-codex-skills`。

## Claude / Codex / Antigravity 能力映射

对 ccsop-owned Claude 显式入口，宿主做 namespace 或消歧时可能显示 plugin 形式 `/ccsop:<name>`；它与表中的逻辑 `/...` 形式等价（包括 `/handoff` 与 `/sop-*`）。host-owned built-in `/simplify` 永不加 plugin namespace。

Codex 生命周期技能要求已安装原生插件且 Codex CLI >= 0.157.1（宿主可能显示 $ccsop:sop-init、$ccsop:sop-update、$ccsop:sop-lang）。Antigravity 生命周期技能要求通过 `agy plugin install` 安装原生插件（`.antigravity-plugin/plugin.json`），并在 `.agents/plugins/ccsop-review/` 绑定项目级 MCP。两者均与五个仓库本地 `.agents/skills/` 技能独立。

| 能力 | Claude | Codex | Antigravity | 策略 |
|---|---|---|---|---|
| `project-sop` | 自动触发 (`project-sop`) | `$project-sop` | `/project-sop` | `managed-dual` |
| `handoff` | `/handoff` | `$handoff` | `/handoff` | `managed-dual` |
| `simplify` | `/simplify` | `$simplify` | `/simplify` | `host-native-equivalent` |
| `sop-flow` | `/sop-flow` | `$sop-flow` | `/sop-flow` | `managed-dual` |
| `sop-tier` | `/sop-tier` | `$sop-tier` | `/sop-tier` | `managed-dual` |
| `sop-init` | `/sop-init` | `$sop-init` | `/sop-init` | `managed-dual` |
| `sop-update` | `/sop-update` | `$sop-update` | `/sop-update` | `managed-dual` |
| `sop-lang` | `/sop-lang` | `$sop-lang` | `/sop-lang` | `managed-dual` |

- simplify 残余差异: Claude `/simplify` 由宿主实现；consumer 修改 SOP §5.A 可能只改变 Claude 侧指导，而 Codex skill 始终读取 machine JSON。

- filesystem ready 不证明当前 Codex session 已发现 skill；必须在新开或 reload 后的 session 验证。
