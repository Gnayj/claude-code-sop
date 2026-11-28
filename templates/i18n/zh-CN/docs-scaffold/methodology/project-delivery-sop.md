# 项目交付 SOP（可复用模板）

> ccsop canonical（英文原版的中文维护版）。`/sop-init` 把它物化进你的仓库；`/sop-lang` 用另一种
> 语言重新物化。机器稳定面（verdict 枚举、`§` 锚点、`code-home:` 字段名及其值、config key、命令名）
> 翻译时逐字保留。

## 1. 目标与范围

1. 目标：让 需求 → 实现 → 测试/验收 → 文档 成为单一闭环，使上下文永不丢失、永不重新推导。
2. 范围：本项目及后续同形态项目（把 `${STACK}` 换成你的 —— 例如 后端 + 前端 + 数据库 + 缓存 + 运维/部署）。

## 2. 原则

1. 契约先行、代码其次：实现前先确认行为契约与验收标准。
2. 小步推进：一次只推进一个可独立验证的子项。
3. 未验收不算完成："已实现" ≠ "已完成"；改动只有过了测试闸门才算完成。
4. 文档即断点：每个关键改动都落进文档，使工作可冷启动恢复。
5. 就事论事：结论与权衡只按 正确性、性能、稳定性、可维护性、风险、成本/收益 评判 —— 绝不为迎合用户偏好。
6. 如实相告：允许（且应当）得出"此方案非最优"或"这应重做"的结论，但永远附具体理由与替代方案。

## 3. 标准文档结构（每项目）

1. `docs/records/current.md` —— 当前状态、已做、未做、关键接口、下一步。
2. `docs/records/archive/<period>.md` —— 按季度/阶段归档的历史增量。
3. `docs/methodology/` —— 交付 SOP、协作协议、工作流总览、模型分级策略。
4. `docs/plans/active/` 与 `docs/plans/completed/` —— 进行中与已完成任务卡。
   - 归档时追加一行 `code-home:` 记录当前事实状态。合法值：
     - `code-home: merged-to-main@<sha>` —— 已合 main。
     - `code-home: merged-to=<branch>@<sha>` — PR 已合入其他目标分支（如 develop）。
     - `code-home: branch=<branch>@<sha>(unmerged)` —— 在 feature/主干分支，尚未合 main。
     - `code-home: deployed@<sha>` —— 已部署生产，不一定在 main。
     - `code-home: doc-only` —— 任务卡只动文档；无代码归宿。
     - `code-home: superseded-by@<sha>` —— 被后续 commit 覆盖/替代。
     - `code-home: reverted@<sha>` —— 已显式 revert。
   - 此字段记录*当前事实*；不强制 closeout 时合并。要点是几个月后你能回答"这个任务的代码现在在哪"，
     而任务卡归档状态与真实部署状态之间不漂移。
5. `docs/design/` —— 模块级功能设计与架构。
6. `docs/runbooks/` —— 环境、部署、运行、验证步骤（栈特定 hook 在此）。
7. `docs/references/` —— schema、生成产物、静态参考材料。

## 4. 需求 → 发版流程

1. 需求澄清
   - 产出：scope、非目标、数据契约、性能目标、验收标准。
   - 契约不清不进编码。
   - **分块确认（默认开，可豁免）**：本轮设计负责人（`Driver-led + reviewer gate` 下是 driver，
     回退到 `dual closed-loop` 后是 reviewer）先只抛"业务目标 + 验收信号"给用户确认，再填
     scope/非目标/契约/风险。目的：给用户 ≥2 个独立验证点，而非一大块 + 一句"OK"。豁免（可直接给草案）：
     1. 用户已给足目标 + 验收契约，无需回问即可写 scope；
     2. 只读任务：review、状态查询、日志/接口诊断、文档调研、历史追溯 —— 无代码改动；
     3. bug 的"是否缺陷"分诊阶段 —— 分块确认在确认为真缺陷、需要修复方案之后才做；
     4. 明显 < ~30 分钟、无数据契约、无新接口、无性能目标的小修（含纯文案/注释/typo）。
2. 设计
   - 产出：API/SQL/缓存/schema/权限/风险/回滚方案。
   - 编码前需用户确认"方案可执行"。
3. 增量实现（按 §4.A 执行 TDD 循环）
   - 一次实现一个场景/子项；避免难以回归的大改。
   - 在 `dev_mode: tdd` 或 `spec-tdd` 下，按任务内局部红 → 绿 → 重构循环推进（§4.A），并在任务边界记录关键按根因确认的行为红 → 绿证据。
   - 实现后必须能编译运行。
4. 自测 + 证据
   - 最低：build 通过 + 行为/回归测试（含 §4.A 任务级红 → 绿证据，或显式 `tdd-exempt: <reason>`）+ 所需集成/性能/关键路径验证 + 日志证据（**必须**用**增量日志窗口** —— 绝不 `tail` 整个日志来判断；见 §6.4）。
5. 用户测试
   - 提供"可复制粘贴运行"的测试命令 + 通过标准。
   - 开发者先在本地跑同一验证脚本，再交给用户。
   - 若改动触及服务端 binary / 前端 build / 依赖脚本的运行时，且验证复用了*已在运行的进程 / 已部署
     服务*，先确认该进程已重启 / 重新部署到本轮 build —— 否则旧进程的结果无效（见 §6.4.6）。
   - 交付前更新断点文档（`docs/records/current.md` + 相关专题文档）。
6. 完成判定
   - 子项只有在用户明确回"test passed"后才算 `done`。
   - **文档 / 方法论 / 只读改动**（无可运行"测试"）：完成信号 = code/design review Pass（或显式豁免）
     + 用户确认 closeout；不必等"test passed"字样。见 §6.2。
7. 文档 closeout
   - 更新 `current.md`（已做 / 未做 / 下一步）。大改动同时更新功能/归档文档。
8. 提交 closeout
   - 完成判定后，把"本轮已验收改动"单独提交。
   - 先完成文档 + 断点更新，再 `git commit`。
   - 未验收/不相关/临时调试内容不得混入该 commit，除非用户明确要求。
9. 并行 session 隔离
   - 多个 session 推进不同任务时，按 `claude-code-sop-collaboration.md §4.7` 建 git worktree
     （兄弟容器路径模式）。

### 4.A 开发模式与 TDD 实施循环

按任务选择开发模式（`dev_mode: tdd | spec-tdd | spike`），将测试先行的快速反馈与 ccsop 的规格、决策和独立评审治理结合起来：

| `dev_mode` | 适用任务 | 保留的前置产物 | 实施循环 |
|---|---|---|---|
| `tdd` | 可复现 bug；解析器、计算函数、规则引擎、协议编解码；配置校验与升级/保留规则；未命中 §4.5 触发条件的边界清晰单模块逻辑 | 简短契约（目标、非目标、行为场景、关键不变量、验证方式）+ 分支契约；可缩减重复描述行为的冗长设计文字 | 按场景执行测试先行红 → 绿 → 重构，随后 §5.A simplify + 全量自测 + 独立评审 |
| `spec-tdd` | 新增外部 API/契约、跨模块/跨系统流程、状态机/重试/去重/恢复、安全/权限/持久化、高风险重构，以及命中任一 §4.5 触发条件的任务 | 完整设计文档（选型与放弃方案代价、系统边界、数据归属、兼容范围、性能目标、非目标、风险/回滚）+ §4.5 design pre-review | 同样按子项/不变量执行测试先行红 → 绿 → 重构，并补充所需的集成/性能/故障验证 |
| `spike` | 可行性验证、算法/因子研究、UI/视觉/交互探索等尚不确定正确输出或有效方案的探索任务 | 明确探索目标、期限、一次性探针位置与三态 verdict（`VALIDATED / INVALIDATED / PARTIAL`，§13） | 先限时探索；任何需要正式落地的产物随后必须转入 `tdd` 或 `spec-tdd` 补齐正式契约与测试后方可交付 |

**优先级与路由规则：**
1. **§4.5 触发条件永远优先**：标注 `dev_mode: tdd` 绝不豁免 `claude-code-sop-collaboration.md §4.5` 的 design pre-review 触发条件。凡命中任一 §4.5 触发条件，**必须**采用 `spec-tdd`、保留完整设计产物并通过设计预审，不存在按任务放行的口子。
2. **按风险默认路由（向后兼容）**：不含 `dev_mode` 的历史任务卡继续有效。新任务省略 `dev_mode` 时按风险保守路由：明确可复现 bug 或未命中 §4.5 的单模块规则/解析器 → `tdd`；命中 §4.5、跨模块或高风险任务 → `spec-tdd`；未知可行性/研究/探索 → `spike`。纯文档/SOP/文案改动继续遵循 §6.2（不要求可运行代码测试）。
3. **旧系统重构规则（先补表征测试）**：修改行为未充分文档化的旧代码前，先编写**现状表征测试**锁定当前可观测行为，并明确区分预期行为与历史缺陷，避免把历史 bug 无意固化为需求。
4. **测试替代与文档保留边界**：把重复的输入输出示例、参数校验拒绝、边界排列组合交给可执行测试（文档保留测试位置与业务规则说明）；文档始终保留选型原因与放弃方案代价、系统边界与数据归属、兼容范围与性能目标、非目标、迁移/发布/回滚方式以及 `docs/records/current.md` 状态断点。

**任务级红 → 绿 → 重构粒度（防流程过重）：**
- 任务入口做一次场景、不变量与约束核对。
- 在 `implement` 内部连续执行多轮本地快速红 → 绿 → 重构（一次一个场景：写失败测试 → 确认行为红 → 最小实现转绿 → 绿灯下重构）；**不要**在每次局部红→绿都发起跨模型评审或重写 `current.md`。
- 在任务边界收敛：owner simplify 预筛（§5.A）→ 全量验证 → 一次独立代码评审 → 用户验收 → closeout。

**按根因区分行为红与环境红（证据必填）：**
- **行为红（有效 TDD 红）**：可直接归因于目标行为/契约缺失或错误的可复现失败——包括断言失败、预期异常/崩溃/退出码/超时、协议或类型错误，以及因计划中的新 API 尚未实现而导致的缺失符号/类型编译错误。
- **环境红（非有效 TDD 红）**：无关依赖缺失、工具链异常、路径错误、测试本身语法错误、fixture 缺失、沙箱或网络故障。必须先修复环境并重新观察到真实行为红后再写实现。
- 在任务级证据中记录预期行为红失败特征及对应的转绿验证命令/结果（纯文档/spike/不可测基础设施改动显式标注 `tdd-exempt: <reason>`）。

## 4.1 委托协作规则（减少重复确认）

1. 当用户说"方案确认后按 SOP 执行"，默认含义是：
   - agent 可直接做 非破坏性实现、build、test、格式化、日志分析、定向清缓存、`git add`、`git commit`；
   - 用户一回"test passed"，agent 即按"提交 closeout"提交已验收改动。
2. 若平台仍需授权，agent 应申请**最小可复用前缀**（持久），而非每命令重问，也不对同类非破坏性命令
   重复要口头同意。
3. "按 SOP 执行"不绕过平台权限系统 —— 它意味着 agent 默认行动，对需授权的命令用最小/持久授权。
4. 以下**永远**需单独显式确认（绝不被"按 SOP"自动放行）：
   - 删除、覆盖、回滚、或重置不可恢复内容；
   - 破坏性操作（`rm`、`git reset --hard`、`git checkout --` …）；
   - 改生产配置或服务；
   - 覆盖数据库数据、不可逆 DDL/DML；
   - 对生产环境 部署 / 重启 / 清空 / 批量写。
5. proposal writer 不扩大这份授权。`codex_implement` / `claude_implement` 只能返回 server
   校验的 patch 工件，从不 apply 到 caller repo。Claude proposal 在 operator 配好 validation
   前默认 `advisory-only / export-only`，flow/tier 命令也永不 enable Claude writer。

## 5. 功能清单（执行时勾）

1. 需求契约已锁定（含 `dev_mode`、行为场景、关键不变量与边界条件）。
2. design 文档或简短契约已更新（§4.A；命中 §4.5 时须完整设计 + 预审）。
3. 实现完成（按 §4.A 执行任务内红 → 绿 → 重构循环，留存关键行为红 → 绿证据或显式 `tdd-exempt: <reason>`）。
4. **按 implement owner 选择的 simplify 预筛已跑或豁免**（Claude：`/simplify`；Codex：
   `$simplify`；见 §5.A）。若触发，自修全部问题再进下一步；若豁免，在自测证据里记理由。
5. Build 通过（如 `${BUILD_CMD}`）。
6. 关键路径测试脚本可跑。
7. 日志可观测（命中/回源/延迟/错误原因）。
8. 缓存场景提供**定向清缓存**命令（禁 `FLUSHALL`）。
9. 提供用户测试命令（优先脚本）。
10. 用户确认完成（常规 = "test passed"；文档/方法论/只读 按 §6.2 = review Pass + 用户 closeout）。
11. 断点文档已更新。
12. 已验收改动单独提交，或显式记录为何尚未提交。
13. 若用户声明"按 SOP"，授权前缀策略遵循最小可复用原则。

### 5.A `/simplify` 或 `$simplify` 提测前预筛（默认强制）

按 implement 所在 CLI 选 skill：Claude Code 用 `/simplify`，Codex 用 repo-local
`$simplify`。它们是 reviewer 闸门之前的廉价本地预筛；Codex skill 完整检查 reuse /
quality / efficiency / coverage 四角并修复确认项，但不替代独立 reviewer。

**触发（机器判据）：**
以下可读判据由与 Codex JSON 相同的 `SIMPLIFY_CONTRACT_V2` 真源生成。Codex consumer 还会读
`.agents/skills/simplify/references/contract.json` 的 canonical bytes；Claude-only consumer
直接使用以下 inline 值，不依赖该 Codex scaffold 路径。

- code 路径 allowlist：`.go`, `.vue`, `.ts`, `.tsx`, `.js`, `.py`, `.sh`；
- 以任务 `review-base-ref` / `review-base-sha` 对应目标的 merge-base 为基线，committed + staged + unstaged + untracked diff 中 allowlist code 的 add+del 合计达到 `30` 行时触发；
- 仅纯文档/SOP/typo、无允许后缀或 allowlist code 未达阈值时为 `EXEMPT`；缺失/无效基线、非 git、detached HEAD、未知或混装契约须报告前置条件失败。
- 旧 V1 的既有非 main 路由使用固定标记 `simplify skipped: V1 does not support the existing target`；按 SOP §9.A 保留完整目标证据，不标 `EXEMPT`。

**流程（触发时）：** 调 owner 对应的 skill → 若"无问题"进 build → 若有问题，就地修复并重跑至无问题
（或剩余项以 inline note 确认为非问题）→ 再自测 → reviewer 闸门。

**不可用 fallback：** 若 skill 因任何原因无法调用，跳过预筛，在自测证据里记
`"simplify skipped: <reason>"`，**不阻塞**，进 reviewer 闸门。

**与 reviewer 闸门的关系：** simplify 不替代 reviewer。它抓廉价的本地复用/质量/效率问题；reviewer
仍覆盖 架构 / scope drift / 跨切面一致性。正交且串行（implement → simplify → 自修 → 自测 → review）。

不可用 fallback 不豁免非法/缺失基线或未知/混装契约；
旧 V1 非 main 路由使用本节 §5.A 生成判据中的固定 `legacy_target_skip_status`；
完整目标证据按 §9.A 处理。

## 6. 测试 SOP（统一判定）

### 6.1 测试层

1. Build：能否编译/打包？
2. 行为 / 单测：契约场景、反例/边界、不变量与回归测试（`tdd` / `spec-tdd` 下测试先行编写）。
3. 接口 / 集成：主响应、错误分支、权限分支与跨模块/协议边界。
4. 性能 / 稳定性：关键路径延迟、并发/故障恢复、缓存命中率、回源行为。
5. 回归：旧功能是否被破坏？

行为/单测通过是必要条件，但在契约同时要求集成、并发/故障、性能/延迟或真实环境验收时**不是充分条件**。

### 6.2 通过标准（全部必需）

1. 行为符合方案与契约（行为测试 + 所需更高层验证）。
2. 无新增阻塞错误（P0/P1）。
3. 关键日志与指标符合预期。
4. 用户明确回"test passed"。

**文档 / 方法论 / 只读改动**（无可运行测试）：1–4 不适用；完成信号是
**review Pass（`codex_code_review` / `codex_design_review` Pass / All-fixed，或显式豁免）+ 用户 closeout**。
纯文档改动仍用单主题 commit + 文档 closeout，但不要求"test passed"字样。

在 **`full-auto`**（`claude-code-sop-collaboration.md §1.A`）下：driver 的自验**仅**对机器可验的验收（build /
测试 / grep-schema-drift 不变式 / spec 符合性）顶替用户"test passed"。**主观质量、真实环境/生产验收、以及
§4.1 永远确认动作仍需用户**（collaboration §1.B / §1.C）。

### 6.3 失败时

1. 保留失败日志 + 复现命令。
2. 状态标 `testing_failed`。
3. 修复后重跑同一验证。

### 6.4 缓存与日志验证标准（默认强制）

1. **增量日志窗口**
   - 每次验证前记录起始行：`N=$(wc -l < ${LOG_PATH})`。
   - 验证后只看增量：`tail -n "+$((N+1))" ${LOG_PATH}`。
2. **缓存命中验证（两次请求法）** *（栈有缓存层时适用）*
   - 第一次请求可回源；第二次同参请求必须命中缓存。
   - 验收须同时显示：回源次数 + 缓存命中次数。
3. **回源路径验证（排除缓存干扰）**
   - 验证 fallback 前只清*目标*缓存 key/pattern（绝不全局 flush）。
4. **脚本化验证（优先）**
   - 每个高频/复杂路径都应有 `scripts/verify_*.sh`，打印 `PASS/FAIL` 并含关键日志摘录。开发者先本地跑，用户再重测。
5. **日志判断约束**
   - 绝不从陈旧历史日志判"通过" —— 用本轮增量日志 + 当前响应。
6. **进程-版本一致性（默认强制）**
   - 若验证依赖运行中的服务进程，不要在代码已改但进程未重启/重部署时开测；先确认接口跑的是本轮 build。

> 栈特定验证 hook（如 CRLF 上传检查、传输限速、主机特定部署约束）作为可配置 hook 存于
> `docs/runbooks/` —— 见设计 §2.3 与 runbooks 索引。上面的*强制*桶保持无条件；只有栈/环境项可配置。

## 7. Backlog 管理 SOP

### 7.1 状态
`todo`（未开始）· `in_progress`（开发中）· `testing`（待用户测）· `done`（用户确认）·
`blocked`（依赖/环境）· `cancelled`。

### 7.2 优先级
`P0`（阻塞主流程 / 生产宕机）· `P1`（核心功能缺失或明显性能问题）· `P2`（体验 / 可维护性）·
`P3`（长期改进）。

### 7.3 记录模板
```text
[ID] [P1] [in_progress] <module>: <one-line item>
- Context: ...
- Contract: ...
- Acceptance: <log keyword + interface behavior + perf target>
- Evidence: <log keyword + interface result>
```

## 8. 文档更新规则（强制）

1. 每完成一个子项就更新 `current.md`。
2. 每个大功能至少一份专题文档（design 或 validation）。
3. 长/堆叠的历史日志移到 `archive`；当前文档保持可读。
4. 文档里的"未做"项必须与真实代码状态一致。

## 9. 提交与发版规则

1. 一 commit 一主题 —— 不混改（单主题 commit，强制）。
2. commit 前至少：build 通过、关键测试通过、文档同步。
3. 发版前再加：配置检查（环境、权限、连接信息）+ 回滚路径。
4. 新外部依赖合法性（GSD slopcheck 思路）：安装 AI 推荐或新引入的第三方依赖前，核验它 —— 官方源 /
   拼写正确（防 typo-squat）/ 活跃维护 / 该版本确实存在；非标准依赖与用户确认，绝不静默安装。

### 9.A Git 分支规则

driver 在任务启动及 review/集成前读取本节。它是两种 CLI 的单一规则真源；技能和 review prompt
只提供入口。这是工作流规则，不是新增 MCP 配置轴，也不能证明托管平台已开启分支保护。

#### 9.A.1 项目声明

按版本发布可选 `git-flow`，持续交付可选 `github-flow`；由用户明确选择，不按技术栈、tag 或已有
develop 自动推断。通过角色映射保留现有分支名。项目声明复用可跨升级保留的 consumer block：

```text
<!-- consumer:begin branching-policy anchor="9.A" -->
branch-profile: git-flow
canonical-repo: https://github.com/OWNER/REPO
stable-branch: main
integration-branch: develop
topic-namespace: none
merge-method: merge
<!-- consumer:end branching-policy -->
```

以上只是示例，不是生效声明。`/sop-init` 在代码围栏外写入已确认值；已有项目使用
`/sop-update --branch-profile <git-flow|github-flow>` 配置或迁移。
block 及六个字段必须各且仅出现一次；拒绝未知、缺失、重复或空字段。`merge-method` 为
`merge|squash`：git-flow 要求 `merge` 且稳定线/集成线不同；github-flow 要求两角色同一分支。
`topic-namespace` 为 `none`，或由小写字母/数字/连字符组成的非空路径段，以 `/` 结尾（如 `codex/`）。

短分支名同时通过 `git check-ref-format --branch` 与完整 `refs/heads/…` 校验；拒绝首字符 `-`、
`@{-1}` 等上下文简写、空白/控制字符、`..`、空路径段，以及与长期分支相同的任务分支。
canonical 远端角色 ref 必须能解析为提交。Git 参数逐项传递，不能把未验证输入拼进 shell。
默认命名为 `[namespace]<type>/<id>`，type 为 `feature|fix|docs|chore|release|hotfix`；可以保留用户
已明确的项目命名规范，但仍须填写 `branch-type`。

`canonical-repo` 接受 HTTPS、`ssh://user@host/path` 或 `git@host:path`；拒绝密码、query、fragment
及控制字符。去掉末尾 `/` 和 `.git` 后比较 host/path 身份；HTTPS/SSH 可对应同一仓库。
同时核验实际 fetch 与 push URL，不能只看 remote 名称。身份有歧义时由用户指明，不能猜测 SSH 别名。
列出具体非法字段或缺失 ref；不能通过自动建分支或擅换 profile 修复。

#### 9.A.2 路由与共同规则

一个任务一个短期分支，并行任务使用独立 worktree。稳定线和集成线通过 PR/MR 接收已完成独立 review、
必要检查及适用验收的改动。本地 merge 后 push 目标不能替代 PR；核验平台合并后的本地同步可以执行。
动作授权见协作 §4.6；禁止强推或绕过分支保护。

| Profile / 类型 | 起点 | PR 目标与必需回流 |
|---|---|---|
| git-flow / feature, fix, docs, chore | 集成线 | 集成线 |
| git-flow / release | 选定的集成线提交 | 稳定线；发布期修复回流集成线 |
| git-flow / hotfix | 实际生产稳定提交/tag | 稳定线 + 集成线 + 各受影响的活动 release |
| github-flow / feature, fix, docs, chore | 稳定线 | 同一稳定线 |
| github-flow / hotfix | 实际生产稳定提交/tag | 稳定线；明确记录受影响的其他维护线 |

release 只接收发布修复、元数据和发布文档，新功能继续走集成线；日常 bug 用 `fix`，不用 `hotfix`。
不受影响或已失效的 release 必须记录排除原因。历史维护线须先明确目标和生产基线，不能把旧版本修复
静默合入当前稳定线。github-flow 不自动引入 develop 或常驻 release；独立 release 分支须有明确项目规则。

git-flow 的 PR 及回流使用 merge commit；平台只允许线性历史时报告配置冲突。github-flow 按声明
使用 `merge` 或 `squash`。冲突在任务分支解决；新提交、冲突修复或目标变更后刷新 diff 并重跑相关检查。
每个回流目标都记录 PR/SHA 后才清理分支；平台自动删除来源 ref 时，从保留的 SHA/PR 恢复可审查分支。

归宿记录目标 PR 最终合并 SHA：真实 main 用 `merged-to-main@<sha>`，其他目标用
`merged-to=<branch>@<sha>`。squash 核验平台 SHA 与最终内容，不要求原任务 tip 成为祖先。
tag 只指向已验收发布提交，公开 tag 不移动。PR 合并、tag、Release 页面和部署分别记录、分别授权；
不要求每个文档 PR 打 tag。

#### 9.A.3 任务契约

进入 implement/review 前，任务卡须有唯一、不编号、不翻译的 `## Branch contract` 标题，
其下一个 `branch-contract` fenced block，填写真实核验值：

```branch-contract
branch-type: feature
branch: feature/<task-id>
start-ref: refs/remotes/<canonical-remote>/<integration-branch>
start-sha: <full-commit-id>
target-branch: <integration-branch>
backflow-targets: none
review-base-ref: refs/remotes/<canonical-remote>/<target-branch>
review-base-sha: <full-target-tip-id>
pr: none
```

必须恰好九个 `key: value` 字段，各出现一次；拒绝未知/空字段、多 block/截断，不从叙述猜值。
`branch-type` 为 `feature|fix|docs|chore|release|hotfix`；回流为 `none` 或逗号加空格分隔的唯一短分支名；
`pr` 为 `none` 或本 PR URL。ref 为无空白、已校验的完整 ref；SHA 为 40/64 位小写十六进制完整提交 ID。
`branch` 须匹配当前工作树，`target-branch` 须匹配实际 PR 和 canonical 远端基线 ref。
起点与审查目标是不同概念，尤其是 release/hotfix；每个回流 PR 有自己的目标/证据记录，一份 diff 不代表所有目标。

#### 9.A.4 Review 基线与证据

每次 simplify/review 前读取真实 canonical 目标 tip；不同于卡内 SHA 时，先验证旧 `review-base-sha`
是新 tip 的祖先再刷新。目标删除/无法解析、身份不符、无共同祖先或目标历史改写时，阻止依赖动作。
即使 HEAD 与新 tip 仍有共同祖先，历史改写也不能自动刷新；报告两份 SHA，保留旧证据失效原因并请用户裁定。

执行 `git merge-base <review-base-sha> HEAD`，committed diff 从所得提交至 HEAD，加上 §5.A 的
staged、unstaged、untracked 三段。记录 base/head SHA、merge-base、diff_spec 与各段证据；
集成线上已有的无关改动不计入本任务。刷新卡前，在独立 `## Review baseline history` 段追加
轮次、旧/新目标 SHA、HEAD、merge-base、diff_spec 和证据链接。标题为固定 ASCII，表格供人阅读，
不做机器列序解析。模板可预置空表，旧卡由 driver 在首次记录时创建；首次刷新前缺该段不算九字段错误，
发生刷新后必须有对应追加记录。

任务卡须在 driver 的 `filesInScope` 内。事实 SHA 刷新/历史追加属于当前已授权任务，不改变起点、目标、
profile 或权限，无须重复授权；reviewer 只读。卡不在 scope 时先报告，不能直接写入。

#### 9.A.5 安装、迁移与恢复

`branching-ready` 每次计算：当前 §9.A/PR 规则、合法声明与角色 refs、已升级任务/入口，以及一致的
simplify V2 JSON/技能/可读段必须同时满足。Claude-only 项目使用内联 V2 口径。
重载或新会话核验实际指令；不能写万能成功标记，也不能用缓存中的旧会话证明升级成功。

| 实际状态 | 处理 |
|---|---|
| 无 block，但存在已核验的旧仓库/起点/目标约定 | `legacy-existing-route`：新旧任务均可沿原路由，保留命名，报告迁移未完成及 `/sop-update --branch-profile …`；不推断 profile |
| 申请 git-flow，但集成 ref 不存在 | 保留原声明/路由；仅新拓扑激活等待获授权的分支初始化 |
| 完整 V1，原目标 main | 原任务按旧契约继续，不标 `branching-ready` |
| 完整 V1，已核验的旧非 main 路由 | 使用 §5.A 固定 `legacy_target_skip_status`，跳过不适用的 V1 预筛，向 counterpart 提供真实目标完整证据；不能标 `EXEMPT` |
| V1，本次新申请非 main/git-flow 路由 | 补齐一致 V2 后激活新路由；已有路由仍可用 |
| ref/SHA 缺失/非法、未知 schema、混装/损坏 V2 | 报前置条件失败并完成 `/sop-update`；不回退 main，不标 `EXEMPT` |
| 非 Git 或 detached HEAD | 分支就绪失败；只读 handoff 可报告原因 |

旧非 main 路由复用 §5.A 不可用 fallback，但同样保留 base/head/merge-base、diff_spec、祖先校验、
history 与历史改写阻塞。固定 ASCII 状态由 simplify 契约分发并受翻译保护；仅跳过旧预筛，独立 review 仍必需。
没有可核验旧路由时补问缺失事实，不能猜一个 main。

普通升级/语言切换保留 consumer payload 原字节。明确 profile/角色设置只修改已选择字段；keep-local、
malformed block 或缺失/重复 §9.A 时，保留声明及该 manifest entry，报告 `unfinished (scoped)`。
保留用户修改的 seed；旧 prompt 下 driver 仍须向 review 提供本节和任务契约。
回退通过 PR 恢复匹配的一组 SOP/技能/JSON/manifests；保留活动任务路由、PR/SHA 历史及 `merged-to=` 事实。
旧版没有 §9.A 时将 block 连同原 anchor 保留于 EOF，标未激活；恢复规则后再锚定，不删除 refs/tag。

#### 9.A.6 平台保护与来源

在 canonical 仓库为稳定线和集成线配置 ruleset/分支规则：要求 PR、项目规定的独立审批与具名必要检查，
阻止强推和意外删除。核验分支匹配、启用/执行状态及 bypass actors 后才报告 `protected`；
未核验为 `unverified`，未配置为 `not configured`。设置保护须取得该项目授权，安装文档不改变平台规则。

依据 [Driessen 模型与 2020 年适用范围补充](https://nvie.com/posts/a-successful-git-branching-model/)
及 [GitHub flow](https://docs.github.com/en/get-started/using-github/github-flow)。PR 交付、显式 profile
与 hotfix 三目标回流是 ccsop 扩展；平台强制机制见
[分支保护](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches)。


## 10. 断点恢复（上下文丢失时）

1. 先读 `docs/records/current.md`（或跑 `/handoff`）。
2. 再读相关专题文档（design/validation）。
3. 追历史，读对应 `docs/records/archive/<period>.md`。
4. 恢复后，改动任何东西前先陈述"当前状态 + 下一步"。

## 11. 可复用 resume prompt

```text
Continue per the SOP:
1) Module: {...}
2) This sub-item: {one verifiable point}
3) Acceptance: {log keyword + interface behavior + perf target}
4) Rule: mark done only after I reply "test passed"
5) Execute: after plan confirmation, advance per the SOP for non-destructive/low-risk actions,
   requesting minimal persistent authorization
6) Require: keep current.md + the topic doc in sync
```

## 12. Bug SOP（缺陷）

### 12.1 流程
1. 分诊 —— 按 §7.2 优先级 `P0`–`P3`；`P0`（生产阻塞）先止血，`P1` 优先修。
2. 复现 —— 步骤、预期、实际、影响面；冻结证据（日志/SQL/响应/截图，≥1）。在 `dev_mode: tdd` / `spec-tdd` 下，只要可行，修复前应先将可复现缺陷固化为失败的行为红测试（§4.A）。
3. 止血（P0/P1）—— 开关/降级/回滚/限流，以最小风险恢复可用。
4. 根因 —— "直接原因 + 触发条件 + 为何此前未暴露"。
5. 修复 —— 最小闭合改动；缺陷修复内避免大重构。
6. 验证 + 回归 —— 缺陷路径重新通过；相关路径回归干净。
7. 完成 —— 用户回"test passed"后才 `done`。
8. 文档 closeout —— 更新 `current.md`：症状、根因、修复、验证命令、状态。
9. 冻结验证 —— 把该缺陷的验证脚本/命令并进 SOP 或功能验证文档，作为同类问题的默认项。

### 12.2 缺陷状态
`todo` · `in_progress` · `mitigated`（仅 P0/P1）· `testing` · `done` · `reopened`。

### 12.3 缺陷卡模板
```text
[BUG-ID] [P1] [in_progress] {module}
- Symptom / Repro / Expected / Actual / Blast radius / Evidence
- Root cause / Mitigation / Fix / Verify command / Pass criteria / State
```

## 13. Spike SOP（可行性实验）

当方案/契约/性能未知、须先实验再选方向时，跑 spike 而非当作 implement 推进。目标：把"试错"与
"交付"分开，使探针代码不渗入主/生产路径。

### 13.1 何时是 spike
1. 可行性 / 性能上限 / 数据契约未知 —— 先证"能不能 / 值不值"。
2. A/B 对比、二分、profiling —— 仅为结论的临时实验。
3. 方案已定、只是写实现 → **不是** spike；走常规流程。

### 13.2 探针代码放置（强制）
1. 优先**一次性独立脚本**（`scripts/spike_*`、`scripts/probe_*`）；不混入主/生产代码。
2. 若必须动主代码：用显式开关隔离（默认关）并在 handoff 或任务卡里登记"临时探针改动 + 清理义务"。
3. 单向依赖：主代码不得 import 探针脚本。

### 13.3 verdict（三态）
每个 spike 以一行收尾：`VALIDATED / INVALIDATED / PARTIAL` + 一行证据 + 数据/日志锚点
（行号、commit、表、延迟数字）。绝不"试了，感觉还行"。

### 13.4 清理 / 固化（强制，二选一）
1. **删除** —— 移除一次性代码；若动过主代码，closeout 前清理（见 §14）。
2. **固化** —— 把持久价值提升为 `scripts/verify_*.sh` 或 baseline/降级开关（保留旧路径作 fallback +
   A/B，不覆盖）。
verdict 本身（verdict + 证据 + 权衡）落进 design 的 implementation-record 小节或 records。

## 14. Closeout 完整性自审（GSD forensics）

§5 在*测试前*查"本轮活干了没"；§14 是*closeout 时*的取证复查 —— "状态有没有漂移 / 遗留有没有混入"。
closeout 前手动跑：

1. `current.md` "未做 / 下一步"与真实代码状态一致 —— 无错设状态，无陈旧 done 项。
2. `git status` 干净 —— 无遗留未提交改动、无废弃 diff、无临时调试输出（`console.log` / `print` / 临时日志）。
3. 探针 / 诊断补丁已清理（按 §13.2 登记）；主代码无裸临时开关。
4. 无 abort/中断留下的半成品 commit 或孤儿分支。
5. 已归档任务卡的 `code-home:` 行真实可查（对照实际 commit/branch/deploy）。
6. 新依赖（如有）已按 §9.4 核验。
