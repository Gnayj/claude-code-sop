# ccsop

[English](README.md) · **简体中文** · [Deutsch](README.de-DE.md)

> **ccsop 交付框架** —— 一个可安装到 Claude Code、Codex 和 Antigravity/Gemini 的插件，把文档驱动的交付工作流打包，使任何
> 仓库一步即可采用。

ccsop 把在真实项目上打磨出的七大构件捆进单个插件：

1. **交付 SOP**（契约先行、小步推进、未验收不算完成、文档即断点）；
2. **协作协议**（driver + 可插拔 reviewer；design/code/fix 评审框架 9.A–9.E）；
3. **可插拔 review MCP 桥** —— `codex` | `claude` | `manual` | `deepseek` | `gemini`；
4. **分级 subagent**（`verify-runner` / `doc-sync` / `deploy-runner`，机械活 = 更省的模型）；
5. **skills**（Claude `/handoff` / Codex `$handoff` / Antigravity `/handoff` 启动摘要、`project-sop` 执行地图）；
6. **文档脚手架**（`docs/{records,methodology,plans,design,runbooks,references}` + 任务卡模板）；
7. 显式的**模型分级策略**。

装上插件、跑 `/ccsop:sop-init`（或 Codex `$ccsop:sop-init` / Antigravity `/sop-init`）、选一个 review provider，就在工作流下开始交付。

## 快速开始

Antigravity / Gemini 主推项目请使用[直接从 Antigravity CLI 安装](#直接从-antigravity-cli-安装)。
Codex 主推项目请使用[直接从 Codex 安装](#直接从-codex-安装)。下列命令是 Claude Code 入口。

```text
1. 安装 ccsop             → /plugin marketplace add Gnayj/claude-code-sop ; /plugin install ccsop@gnayj
2. reload + /ccsop:sop-init  → 脚手架 docs/ + .codex-review/config.toml + .ccsop/manifest.json
                               （会问：项目名、语言、review provider、translation provider）
3. 配置 provider             → codex: 可解析 Codex CLI（config path / package / PATH）+ 已登录
                               claude: Claude CLI 已登录或设置 ANTHROPIC_API_KEY
                               manual: 无
4. 写你的第一份 design        → docs/design/<module>/<id>-design.md（从 _template-design.txt）
5. design review（若 §4.5）  → codex_design_review → Go / Go-after-fixes
6. 在分支上 implement         → 一个子项；Claude /simplify 或 Codex $simplify 预筛；自测
7. code review               → codex_code_review → Pass / Pass-after-fixes
8. 用户验收                   → 跑 verify 命令，回 "test passed"
9. closeout                  → 单主题 commit + handoff + code-home: ；按声明目标交付 PR（§9.A / §4.6）
```

session 启动时，调 Claude `/handoff` 或 Codex `$handoff` 拿 ~150 行状态摘要，而非全读。

## 安装、升级与首次运行

### 直接从 Antigravity CLI 安装

Antigravity CLI（`agy`）可通过 `.antigravity-plugin/plugin.json` 原生安装 ccsop，并运行生命周期技能
（`/sop-init`、`/sop-update`、`/sop-lang`），无需启动 Claude 或 Codex 会话。

```bash
agy plugin install https://github.com/Gnayj/claude-code-sop
# 或从本地克隆安装：
agy plugin install /path/to/ccsop
agy plugin list --json
```

在目标仓库新开 Antigravity 会话，调用 `/sop-init`。Antigravity 发起的全新安装默认选择
`gemini+gemini` 与独立 `codex` 评审（也可显式选 `gemini`、`deepseek`、`claude` 或 `manual`）。
初始化生成 `docs/`、五个共享 `.agents/skills/` 仓库技能、`AGENTS.md` 指针，并通过随包预打包的
`server.js --bind-antigravity-mcp` 入口在 `.agents/plugins/ccsop-review/` 完成项目级 4 文件原子
MCP 绑定（绝不修改全局 `~/.gemini/config/mcp_config.json`）。完整说明见
[Gemini 与 Antigravity 安装、隔离与回退指南](mcp/codex-review/GEMINI.md)。

### 直接从 Codex 安装

从 v0.4.0 起，Codex CLI >=0.157.1 可以安装 ccsop 并运行生命周期技能，无需启动 Claude
会话。同一发布包保留 Claude Code 插件入口。

```bash
codex plugin marketplace add Gnayj/claude-code-sop --ref v0.4.0
codex plugin add ccsop@gnayj
```

在目标仓库新开 Codex 会话，调用 `$ccsop:sop-init`。选择 `codex+codex` 和 `deepseek`，
由 Codex 主推与实现，DeepSeek 独立评审。初始化生成五个项目技能和项目级 MCP 注册。
API Key 放在被 Git 忽略的本机 env 文件中；完成凭据接线后重连 MCP。完整步骤见
[Codex 安装、升级与验证指南](mcp/codex-review/CODEX.md)。

安装包提供的 `$ccsop:sop-update` 和 `$ccsop:sop-lang` 复用既有来源记录和内容保护规则。
它们与 `.agents/skills/` 下的五个仓库技能独立。须用新会话核验技能发现。

### 从 Claude Code 安装

Claude Code marketplace 继续受支持。其 `/ccsop:sop-init` 和 `/ccsop:sop-update` 物化相同
脚手架，并在 flow 涉及 Codex 时生成项目技能。按主推宿主选择安装入口，两者使用相同模板和评审桥。

发布版 review 桥是**预 build 的自包含 JavaScript bundle**。无需 TypeScript build；已有兼容且已登录
的 Codex CLI 时，也无需 `npm install`。只有完全找不到 Codex binary 时，setup/update 命令才会提供
package fallback。运行 bundled MCP server 仍需要 Node.js。

### Claude Code 全新安装

在 Claude Code 内：

```text
/plugin marketplace add Gnayj/claude-code-sop
/plugin install ccsop@gnayj
/reload-plugins
/ccsop:sop-init
/reload-plugins
```

第一次 reload 激活刚安装的插件命令。随后 `/ccsop:sop-init` 脚手架
`docs/`、`.codex-review/config.toml`、`.ccsop/manifest.json` 和四份 review-prompt seeds。
只有 flow 涉及 Codex 或明确请求时，才会在 host/migration gate 通过后加入 repo-local Codex
skills。命令只添加缺失文件、跳过已有文件、不 commit，且没有 `--force` 时绝不覆盖。最后一次
reload 让插件 MCP server 读取新建的项目 config。

ccsop release 同时带插件版本与不可变 Git tag；marketplace 解析当前 release commit。

### 升级已有 Claude Code 安装

用户级安装可在 shell 中运行：

```bash
claude plugin marketplace update gnayj
claude plugin update ccsop@gnayj --scope user
```

在 Claude Code 内的等价命令是：

```text
/plugin marketplace update gnayj
/plugin update ccsop@gnayj
/reload-plugins
```

使用新版命令前，必须重启 Claude Code 或运行 `/reload-plugins`；旧 session 可能仍指向已 orphan
的旧插件 cache。然后在每个已经存在 `.ccsop/manifest.json` 的项目中运行：

```text
/ccsop:sop-update
```

`/ccsop:sop-update` 更新 ccsop-owned 文件及 pristine generated seeds，保留 consumer-owned
或本地修改内容；遇到冲突会报告而不是覆盖。若输出 scoped `/mcp` reconnect 或 restart 指引，
按提示处理。

如果仓库曾用 v0.2.13 以 zh-CN 初始化，可能缺少
`.codex-review/templates/implement.md.tpl` 及对应 manifest entry。升级到 v0.2.14 后，标准的
reload/restart + `/ccsop:sop-update` 会在两者都不存在时以 `new-seed-added` 补齐。如果该路径
已经存在无 provenance 的文件，ccsop 会保留它并报告 provenance conflict，不会覆盖。

最初由 v0.1.0 接入的仓库可能仍使用历史 manifest ID
`review-prompts/<basename>`。在 v0.2.15 中，`/ccsop:sop-update` 只识别
“官方 legacy ID 与 `.codex-review/templates/<basename>` 路径精确对应”的组合，先原子规范为
`templates/review-prompts/<basename>`，再完成标准四 prompt reconciliation。未知、错配、
已退役、重复或碰撞的 provenance 仍然 fail-closed。解除该 guard 时，应核实后把官方 entry
修成精确 canonical ID，或删除 bogus manifest entry 后重跑；只改 `owner` 或选择 keep-local
不能消除 namespace 歧义。

### 验证 Claude Code 与 Codex CLI

1. 运行 `claude plugin list --json`，确认 `ccsop@gnayj` 显示预期的已发布版本。
2. 确认目标仓存在 `.ccsop/manifest.json` 和四份
   `.codex-review/templates/{design-review,code-review,fix-review,implement}.md.tpl`。
3. 按 `/sop-init` 或 `/sop-update` 报告的 Codex-scaffold 分支核对：
   - `claude+claude` 且既没有 legacy skill、也没有既存 canonical tree：
     `.agents/skills` 不存在是预期。明确请求 scaffold 是首次 `/sop-init` 的能力；canonical
     tree 一旦存在，`/sop-update` 会维护它，但不会新建缺失的 tree；
   - flow 涉及 Codex、host gate 通过且无 migration/provenance conflict：应存在
     `.agents/skills/{project-sop,handoff,simplify,sop-flow,sop-tier}/SKILL.md` 和
     `AGENTS.md` 的 ccsop pointer；
   - host gate 未通过或 migration/provenance conflict 未解：应保留原文件和 pointer，并报告
     scoped conflict；不要断言 canonical skills 必须存在。
4. canonical skills 存在时，使用 Codex CLI `>=0.145.0-alpha.2`，在该仓启动一个**新**
   Codex session，并调用 `$handoff`。
5. 若要从 Codex 侧自动 review/调用控制工具，运行 `codex mcp list`，确认同一个
   `ccsop-review` stdio server 已注册且 enabled，并且它的 `--config` 参数指向当前仓的
   `.codex-review/config.toml`。Codex 侧没有针对当前项目正确注册 MCP 时，repo-local skills
   仍会加载，但跨模型 review 需要用户手工 relay。

### 从 clone 加载

若要固定或修改某个 revision，而不是通过 marketplace 安装：

```bash
git clone https://github.com/Gnayj/claude-code-sop /path/to/ccsop
cd /your/repo && claude --plugin-dir /path/to/ccsop
```

**Provider 仅在 review 时才需要。** 脚手架（`/sop-init`）不需 provider。准备 review 时再配一个：
`codex`（兼容 Codex CLI + 已登录）、`claude`（CLI backend 使用已登录 Claude CLI；API backend
使用 `ANTHROPIC_API_KEY`）或 `manual`（无）。插件命令始终带命名空间，例如
`/ccsop:sop-init`。

## 选 review provider

| Provider | 是什么 | 优点 | 缺点 / caveat |
|---|---|---|---|
| `codex`（默认） | 经 bundled Codex provider review | **跨模型异构** —— 独立模型抓到 driver 自己模型看不见的盲区；这是已验证路径 | 需 Node + 兼容且已登录的 Codex CLI，或可选 package fallback |
| `claude` | 经 Claude CLI 或 Anthropic API review | 支持已登录的 CLI subscription 或 API backend | **丢失跨模型异构** —— fresh 对抗实例部分补偿但不等价；需已认证的兼容 CLI 或 API key |
| `manual` | 写 prompt、贴回 verdict | 零依赖；人 / 外部 reviewer | 两阶段（prepare → submit）；你提供 verdict |
| `deepseek` | DeepSeek 官方 API | Codex/Gemini 主推时使用独立 reviewer；无需 Claude CLI | 需要 API Key/余额；只评审注入文档和 diff，无仓库工具 |
| `gemini` | Antigravity CLI（`backend="cli"` 默认）或官方 Gemini REST API（`backend="api"`） | **订阅优先 CLI**：在独立临时 `HOME` 中运行 `agy`（不额外计费，绝不静默回退付费 API）；也支持显式切 API | CLI 需已登录 `agy`；API 需 `GEMINI_API_KEY`；只评审注入文档和 diff（`can_read_repo=false`） |

通过 `review.provider="gemini"` 和 `[review.gemini]`（或 `/sop-tier gemini ...` / `$sop-tier gemini-review ...`）
选择 Gemini。`backend` 默认为 **`"cli"`**（在仅含 `0600` OAuth 令牌副本与空 `mcp_config.json` 的
`0700` 临时 `HOME` 中复用 Antigravity 订阅），且绝不静默回退付费 `backend="api"`。
[Gemini 与 Antigravity 指南](mcp/codex-review/GEMINI.md)。

通过 operator `review.provider="deepseek"` 和 `[review.deepseek]` 选择 DeepSeek；默认
`deepseek-flash`、effort=`high`、context 估算分母 `828000` tokens。启动 MCP 时加载
`DEEPSEEK_API_KEY`，不把密钥放进 Git 或 TOML。[配置、验证与回退](mcp/codex-review/DEEPSEEK.md)。
DeepSeek、Gemini 与 manual 覆盖所有阶段，包括旧 fix；撤销 DeepSeek 或 Gemini 后按当前 code
阶段规则重新派生其 fix reviewer。其他 codex/claude 值在 owner 存在时按流程矩阵派生。切换保留审计，不跨后端复用会话。

## 协作流程（谁 design × 谁 implement）

除了选 reviewer，你还可以把**工作本身**在 **Claude**、**Codex** 和 **Gemini** 三个模型之间拆分
（`claude-code-sop-collaboration.md §1.D`）。9 个可切换流程，命名
`<design_owner>+<implement_owner>`：

| 流程 | design | design review | implement | code review | 你在哪个 CLI 推 |
|---|---|---|---|---|---|
| `claude+claude`（默认） | claude | codex | claude | codex | Claude Code |
| `claude+codex` | claude | codex | codex | claude | Claude Code |
| `claude+gemini` | claude | codex | gemini | codex | Claude Code |
| `codex+codex` | codex | claude | codex | claude | Codex CLI |
| `codex+claude` | codex | claude | claude | codex | Codex CLI |
| `codex+gemini` | codex | claude | gemini | codex | Codex CLI |
| `gemini+gemini` | gemini | codex | gemini | codex | Antigravity CLI |
| `gemini+codex` | gemini | codex | codex | claude | Antigravity CLI |
| `gemini+claude` | gemini | codex | claude | codex | Antigravity CLI |

- **上表展示默认 reviewer**（`claude→codex`、`codex→claude`、`gemini→codex`）。显式 DeepSeek 或
  Gemini 覆盖所有评审列，owner 不变；manual 强制手动传递。下述 proposal/主持模式启用 DeepSeek 或
  Gemini 时，也由其承担独立评审闸门。
- **你从 design owner 的 CLI 主推。** 拆分流程（`claude+codex` / `codex+claude`）下 implement 段
  （implement → code review → fix → ready-to-test）在 implementer 的 CLI 里对着一张必出的
  implement 任务卡跑完；交接靠 `current.md` + 任务卡。
- **`claude+codex` 加成 —— 主持模式**：该格可以完全不切 CLI。配置 `[implement] enabled = true`
  后，driver 经 `codex_implement` 向 codex 写手派发有界工单：codex 在隔离 scratch 干活，server
  按卡内 ```files 白名单校验结果（任何越界终态改动 ⇒ 整单拒绝、什么都不产出）并返回 **patch
  工件** —— driver 自己 review 后亲手 apply（`git apply --check` → `git apply`）。工具从不写你的
  仓库，也没有任何自动 apply。
- **`codex+claude` 可选 proposal 模式**：Linux + `bwrap`/`prlimit` 且有已认证、版本受支持的
  Claude CLI 时，schema 2 暴露 `claude_implement`。它复用同一 snapshot/capture/allowlist
  transaction，只给 Read/Edit/Write、不给 Bash，并校验 task-card SHA、durable design/daily
  budget、process-group cancellation 与 server 侧断网 validation。默认 `enabled=false`，
  flow 不会自动开启；validation 未配置时只产诚实的 `advisory-only / export-only` 工件。
- **切换**走共享控制面：Claude 主推流用 `/sop-flow`（`claude+*`），Codex 主推流用 `$sop-flow`
  （`codex+*`），Antigravity / Gemini 主推流用 `/sop-flow`（`gemini+*`）。三者都调用 schema-valid
  `ccsop_configure` writer，下一次 bridge 调用即读到新配置，无需 restart。按 session 口头指定
  （"这单 codex+claude"）仍是只读 override。schema 1 保持 **manual relay**；schema 2 展示真实
  Claude proposal adapter 的 enable/validation/apply readiness。
  每次 mutation 会把 preimage 按内容寻址保存到
  `<meta.repo_root>/.ccsop/backups/config/<sha256>.toml`。这些是 operator-retained 恢复数据
  （不会自动过期）；保持 `.ccsop/backups/` 不提交，并只按本仓 retention policy 清理旧条目。
- flow 涉及 Codex（或明确请求）时，`/sop-init` 会在 host/migration gate 通过后于 canonical
  `.agents/skills/` 下铺五个 repo-local Codex skills：
  `$project-sop`、`$handoff`、`$simplify`、`$sop-flow`、`$sop-tier`。最低要求 Codex CLI
  `>=0.145.0-alpha.2`。`/sop-update` 只迁移 provenance 证明 pristine 的 legacy
  `.codex/skills/project-sop`；modified / unknown / divergent 均保留并报 conflict。可验证的精确
  迁移可用 `/sop-update --rollback-codex-skills` 回滚。

## 工作流一览

```mermaid
flowchart TD
    A([澄清 scope]) --> B[写 design 文档]
    B -->|"§4.5 触发"| DR{{design review}}
    B -->|无触发| I[在分支上 implement]
    DR -->|"Go / Go-after-fixes"| I
    I --> S["宿主原生 simplify 预筛"]
    S --> T[自测]
    T --> CR{{code review}}
    CR -->|"Pass / Pass-after-fixes"| V[用户验收]
    CR -->|"No-Go / 断路器"| I
    V -->|"test passed"| C[closeout]
    C --> M([PR 合入声明目标])

    classDef review fill:#fff3cd,stroke:#d39e00,color:#000;
    class DR,CR review;
```

两个黄色节点是 reviewer 闸门：reviewer **只读**运行（无网络、无写），driver 机械执行 verdict，只在
断路器或 `No-Go` 时叫你。交付按明确动作授权执行任务分支 push → 目标 PR → 检查后平台 merge → 核验回流/清理。
完整流程、失败模式、回滚 playbook：`docs/methodology/workflow-overview.md`。

## 执行框架 —— 为什么有效、最佳实践、注意点

**你得到什么。** 一个单一闭环 —— *契约 → design → review → implement → review → test → closeout → 合并*
—— 每一步都落进文档，使工作可冷启动恢复、不重新推导。具体：

- **契约先行、小步推进与任务级 TDD（`dev_mode`）**：按任务选择 `tdd`（有界规则/解析器/缺陷）、`spec-tdd`（跨模块/API/高风险，命中 §4.5 触发时必选）或 `spike`（限时探索后再固化）；在任务内跑快速局部红 → 绿 → 重构循环（任务级收敛，不按每轮红绿刷 handoff），区分因果行为红与环境红，并通过防作弊评审（无正当理由削弱断言/跳过测试且丢失契约覆盖一律标 `Critical`）守住测试真实性。
- **独立、可插拔的 review**：design/code/fix review 由独立模型做 —— `codex`（默认）给跨模型异构、抓你自己
  模型的盲区；`claude` / `gemini` / `manual` / `deepseek` 也行。
- **文档即断点**：`current.md` + 任务卡 + `code-home:` 留下几个月后可恢复的痕迹。
- **模型分级**：判断用强模型，机械 agent 用更省的档（`model-tier-strategy.md`）。
- **自治档位**（config 里 `[collaboration] autonomy`）：跑 **`gated`**（你确认每道闸）或 **`full-auto`** ——
  driver 跑完整循环、只在某个决定确实该你拍时才停，最后出一份 run 报告。
- **流程矩阵**（config 里 `[collaboration] design_owner / implement_owner`）：把 design 和 implement 在
  `claude` / `codex` / `gemini` 间拆分（9 个流程，见上文"协作流程"）—— 默认由对侧 review（`gemini -> codex`），你从 design owner 的 CLI 主推。
- **消费者扩展块**：把项目自有内容放进 ccsop 托管的 Markdown 文档里
  （`<!-- consumer:begin <slug> anchor="<章节号>" -->` … `<!-- consumer:end <slug> -->`）——`/sop-update`
  绕着它重渲染，框架更新与你的扩展共存；纯译文修订现在也能送达翻译仓（`translation_source_sha`）。

**最佳实践。**

- 先 **`gated`**；对验收可机器验的良定义工作再升到 **`full-auto`**。
- 对**品味/风格重**或**大批量**工作，先取一份**抽样 checkpoint** 再批量产出 —— full-auto 内建这条，使它不会
  在规模上"高效地跑偏"。
- 让 **reviewer** 裁技术分叉；把你的注意力留给 偏好/业务/验收 类判断。
- 让 `current.md` 当当前状态的单一真源；session 启动调 Claude `/handoff` 或 Codex `$handoff`。

**注意点。**

- `full-auto` **绝不**自动做 破坏性/生产/不可逆 动作、**绝不** push 私→公或推任何远端、**绝不**自动发布/部署
  —— 这些永远升级给你。
- 对主观质量或真实环境行为，**自验 ≠ 你的验收**；full-auto 会升级这些（它只自验机器可验的闸）。
- 若某个所需检查**跑不了**（缺 key / 权限 / 工具），full-auto **停下**，而非声称它过了。

见 `docs/methodology/claude-code-sop-collaboration.md` §1.A–§1.C（自治档位 + 升级谓词 + 自验边界）和
`workflow-overview.md` 看完整流程。

## 命令与 skills

<!-- ccsop:host-surface:start -->
### Claude / Codex / Antigravity 入口映射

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
<!-- ccsop:host-surface:end -->

- Claude `/sop-init` / Codex `$ccsop:sop-init` / Antigravity `/sop-init` —— 首次脚手架向导。
- Claude `/sop-flow` / Codex `$sop-flow` / Antigravity `/sop-flow` —— 通过 `ccsop_configure` 查看或切换 standing flow（各宿主仅改写自身 `design_owner` 前缀）。
- Claude `/sop-tier` / Codex `$sop-tier` / Antigravity `/sop-tier` —— 通过 `ccsop_configure` 查看或设置已消费的 reviewer（`codex`/`claude`/`gemini`）与 Codex-dispatch 档位。
- Claude `/sop-update` / Codex `$ccsop:sop-update` / Antigravity `/sop-update` —— 拉 ccsop-owned 文档更新（冲突安全；绝不碰你的 `records/current.md`）。
- Claude `/sop-lang <lang>` / Codex `$ccsop:sop-lang` / Antigravity `/sop-lang` —— 用另一种语言重新物化文档（翻译一次，机器稳定面保留）。
- Claude `/handoff` / Codex `$handoff` / Antigravity `/handoff` —— session 启动 / 切任务的结构化项目状态。
- 共享 `.agents/skills/`（`project-sop`、`handoff`、`simplify`、`sop-flow`、`sop-tier`）—— Codex CLI 与 Antigravity CLI 共用的 canonical 仓库执行与控制 UX。

## 布局

```
ccsop/
├─ .claude-plugin/plugin.json        Claude Code 插件 manifest（commands/agents/skills/mcpServers）
├─ .codex-plugin/plugin.json         Codex 原生插件 manifest（./codex-skills/）
├─ .antigravity-plugin/plugin.json   Antigravity 原生插件 manifest（./antigravity-skills/）
├─ antigravity-skills/               Antigravity 生命周期技能（sop-init · sop-update · sop-lang）
├─ codex-skills/                     Codex 生命周期技能（sop-init · sop-update · sop-lang）
├─ commands/                         /sop-init · /sop-flow · /sop-tier · /sop-update · /sop-lang
├─ agents/                           verify-runner · doc-sync · deploy-runner（sonnet 档）
├─ skills/                           handoff · project-sop
├─ mcp/codex-review/                 可插拔 review 桥（codex | claude | manual | deepseek | gemini）
├─ templates/                        docs-scaffold/（canonical EN）+ config.toml.tpl + review-prompts/ + i18n/
└─ docs/design/ccsop-framework/      框架自己的 design 文档
```

## 分支规则

每个消费项目在项目 SOP §9.A 显式声明 `git-flow`（按版本发布）或 `github-flow`（持续交付），
以及 canonical 仓库和分支角色。任务使用独立分支与目标 PR；发布/hotfix 修复回流受影响开发线/release。
审查以实际 PR 目标为基线，旧项目迁移期间可保留已核验的原路由。

首次 `/sop-init` 选择；已有项目用 `/sop-update --branch-profile <git-flow|github-flow>` 及该命令的角色参数配置。
普通升级与换语言保留声明，平台分支保护需另行配置并核验。
[完整规则](templates/i18n/zh-CN/docs-scaffold/methodology/project-delivery-sop.md#9a-git-分支规则)。

## License

[MIT](LICENSE).
