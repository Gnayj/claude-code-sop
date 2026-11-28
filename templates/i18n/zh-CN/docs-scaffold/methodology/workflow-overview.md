# 工作流总览 — driver-led + reviewer

> `driver-led + auto review` 流程的端到端总览，整合 SOP、协作协议、review-bridge 设计。**无新
> 规则** —— 仅整合 + 速查。"Driver" = 主推会话（`design_owner` 负责澄清/设计/dev_mode/验收/closeout，`implement_owner` 负责实现/TDD/自测，单 owner 流程下二者合一，见协作协议 §1.D）；"reviewer" = `review.provider` 选定者。

## 1. 协作模式（速查）

两种在用模式（见 `claude-code-sop-collaboration.md §1`）：

| 模式 | review 通信 | implement / closeout | 何时 |
|---|---|---|---|
| **`driver-led + auto review`**（桥接好时默认） | MCP 自动调起 reviewer（`codex_design_review` / `codex_code_review` / `codex_fix_review`） | `implement_owner` 实现；`design_owner`（driver）closeout（单 owner 流程下同一会话） | 日常迭代 |
| `driver-led + reviewer gate` | 用户**手动**转发 diff / verdict（或 `review.provider=manual`） | `implement_owner` 实现；`design_owner`（driver）closeout（单 owner 流程下同一会话） | 桥宕机，或想手动控制 |
| `reviewer-led closed loop`（fallback，休眠） | 用户/自动化转发 | reviewer 拥有 design + 验收 + closeout；driver 只 implement | 想让 reviewer 拥有 design/验收（见协作协议 §1 模式 3 / §8.1） |

拆分 flow 的 proposal adapter 只是可选传输，不是新授权：`claude+codex` 可用
`codex_implement`；schema-2 `codex+claude` 可在 Linux+bwrap 上使用由 operator 独立开启的
`claude_implement`。两者都只返回 patch。Claude validation 未配置时明确为
`advisory-only / export-only`。

## 2. 端到端流程

```
(1) 需求澄清
    Driver 主导；SOP §4 "分块确认"；用户给出业务目标 + 验收信号
        ↓
(2) 设计与 dev_mode 选择（SOP §4.A：`tdd` | `spec-tdd` | `spike`）
    design_owner（设计主推方）锁定场景/不变量/验证方式并写 design.md（未命中 §4.5 的 `tdd` 可精简；`spec-tdd` 保留完整设计；`spike` 明确期限与探针）
    产出：docs/methodology/<id>-design.md  或  docs/design/<module>/...
        ↓
   命中 §4.5 触发？ ── 否 ──→ 跳过 design review（命中则绝不豁免，必须走 `spec-tdd`）
        │ 是
        ↓
(3) codex_design_review（自动）   verdict ∈ {Go, Go-after-fixes, Rereview-after-fixes, No-Go}
        Go / Go-after-fixes      → 机械修复 → implement
        Rereview-after-fixes     → 修复 → 复审
        No-Go                    → 停，报告用户，重新设计
        ↓
(4) Implement 从任务已核验 start-ref 分支（SOP §9.A），一个任务一个分支（implement_owner；单 owner 流程下与 design_owner 合一）
    implement_owner 在任务内按场景执行本地红 → 绿 → 重构循环（SOP §4.A；不按局部循环刷评审/交接）
    N=1 单轮：无 implement card；N≥2：每阶段一张 card
    每个 commit 单主题
        ↓
(5) simplify（Claude /simplify | Codex $simplify；对本任务 PR 目标的允许代码 ≥30）
    TRIGGER → 跑 owner 对应 skill → 自修 → 重跑至干净
    EXEMPT / 不可用：按 SOP §5.A + §9.A；无效基线或契约混装 → 前置条件失败
        ↓
(6) 自测（implement_owner）   build / test / 增量日志窗口 / verify 脚本 (SOP §6.4)
        ↓
(7) codex_code_review（自动）   verdict ∈ {Pass, Pass-after-fixes, Rereview-after-fixes, No-Go}
        Pass / Pass-after-fixes  → 机械修复 → "可提测"
        Rereview-after-fixes     → 修复 → 复审（超轮次上限后断路器触发）
        No-Go                    → 停，报告用户
        ↓
(8) 用户验收   用户跑 verify 命令，回 "test passed" / "failed: X"
        "test passed" → Closeout      "failed" → 仍在 implement；修复 → 重测
        ↓
(9) Closeout（driver，单 commit）   handoff closeout + 任务卡归档 + code-home: 行
    N=1：把 closeout 摘要追加到 design.md implementation-record 小节
    N≥2：把每阶段 implement card 归档到 docs/plans/completed/<module>/
        ↓
(10) 向已声明 canonical 目标交付 PR（协作 §4.6）
    获授权 push 任务分支 → 目标 PR → 必需检查/review → 平台合并 → 核验回流/清理
```

## 3. 各阶段产物

| 阶段 | 产物 | 路径 |
|---|---|---|
| (2) 设计 | `<design-id>-design.md` | `docs/methodology/`（方法论）/ `docs/design/<module>/`（功能） |
| (3) design review | review envelope | 桥状态；design.md 顶部记录 review chain（Round N verdict + finding ids） |
| (4) Implement | 从核验 start-ref 创建任务分支 | branch-contract（SOP §9.A） |
| (4) Implement card | 多轮时每阶段一张 | `docs/plans/active/<design-id>-<phase>-implement.txt`（单轮：无） |
| (5) simplify | 自测证据 | implement commit / verify 证据记录 TRIGGER/EXEMPT + 理由 |
| (6) 自测 | verify 脚本 / 接口结果 | `scripts/verify_*.sh`（运行时功能）+ 增量日志 |
| (7) code review | review envelope | 桥状态；closeout commit 引用 review chain |
| (8) 用户验收 | "test passed" / "failed: X" | 用户回复 |
| (9) Closeout | closeout commit + 归档 | N=1：design implementation-record；N≥2：implement card + `completed/<module>/` |
| (9) `code-home:` | 单行 key:value | design 文档末尾，或 implement card 末尾 |
| (10) 合并 | canonical 目标 PR + 必需回流 | code-home 记录目标最终 SHA |

## 4. 单 design.md vs design+implement 双卡

- **单 design.md（默认）：** 一份 `<id>-design.md` 既是设计也是该轮契约；implement card 仅用于
  多轮 / 多人接力。适配自动 review（无需 card 作接力）。
- **双卡（legacy）：** 分开的 design + implement card；适配 reviewer-led 拆分流程。

决策矩阵（同 `collaboration §4.1`）：

| design scope 阶段数 | implement card |
|---|---|
| N=1 单轮 | 无；closeout 摘要 → design implementation-record |
| N≥2 独立 closeout 阶段 | 每阶段一张（从 `_template-implement.txt`） |
| N=1 中途暂停 / 接力 | 一张 card，在阶段切换处创建 |

## 5. 流程中的 handoff 与 simplify

| skill | 阶段 | 触发 | 产出 / 行为 |
|---|---|---|---|
| Claude `/handoff` / Codex `$handoff` | (1) 之前 / session 启动 / 切换 active 任务 | 用户说 "按 SOP 推进 / 现状如何 / 继续 <task>" | 重读 `current.md`；输出结构化 handoff |
| Claude `/simplify` / Codex `$simplify` | (5) implement 后、自测前 | 以下 inline 生成判据；Codex 还读取 canonical JSON | 四角预筛；driver 自修；不替代 reviewer |

以下可读触发判据由 `SIMPLIFY_CONTRACT_V2` 生成（因此 Claude-only consumer 不依赖 Codex
scaffold 路径）：

- code 路径 allowlist：`.go`, `.vue`, `.ts`, `.tsx`, `.js`, `.py`, `.sh`；
- 以任务 `review-base-ref` / `review-base-sha` 对应目标的 merge-base 为基线，committed + staged + unstaged + untracked diff 中 allowlist code 的 add+del 合计达到 `30` 行时触发；
- 仅纯文档/SOP/typo、无允许后缀或 allowlist code 未达阈值时为 `EXEMPT`；缺失/无效基线、非 git、detached HEAD、未知或混装契约须报告前置条件失败。
- 旧 V1 的既有非 main 路由使用固定标记 `simplify skipped: V1 does not support the existing target`；按 SOP §9.A 保留完整目标证据，不标 `EXEMPT`。

## 6. 失败模式

| 症状 | 处理 | 出处 |
|---|---|---|
| `codex_code_review = No-Go` | 停；报告用户；不自动重启循环 | collaboration §3 |
| `codex_code_review` 反复 `Rereview-after-fixes` 超上限 | 断路器触发；停，报告 | 桥设计（breakers） |
| `codex_design_review = No-Go` | 重新设计；不进 implement | collaboration §4.5 |
| simplify 误报 | inline note + 证据 "non-issue: <reason>"；继续到 reviewer（其仍可否决） | SOP §5.A |
| 用户验收 "failed: X" | 未 closeout；修复 → 重自测 → 重测；无 closeout commit | SOP §6.3 |
| build / test 失败 | implement 内正常修复；别报 "可提测" | SOP §5 |
| 桥 / provider 不可用 | 降级为手动转发；记录理由；不自动重启自动通道 | collaboration §3 |
| §4.5 触发不明 | 默认走 pre-review | collaboration §4.5 |
| PR 检查失败 / 目标历史改写 | 阻止合并或基线刷新；保留证据，在任务分支修复并重跑相关检查 | SOP §9.A；协作 §4.6 |
| session 阻塞（fix 循环卡住 / 等用户） | 起 git worktree，另开 session 做别的活 | collaboration §4.7 |
| handoff 漏关键信息 | 调用后再 Read 完整任务卡 / design 文档 | collaboration §4 |
| simplify 不可用 | 跳过 + 记录理由；非阻塞 | SOP §5.A |
| fix 循环不收敛（同一 Critical 复现 / Critical 总数 2 轮持平 / 回归 ping-pong） | 标记 stall；停；报告分歧 + ≥2 选项；在软上限处升级 | collaboration §9.E |
| 试验/诊断补丁留在主代码 | 探针放进一次性脚本 + 三态 verdict；临时主代码改动登记，closeout 时清理或固化 | SOP §13 + §14 |
| 无正当理由削弱断言/跳过测试或共享误解 | reviewer 对移除必需契约/不变量覆盖或规避 finding 判 `Critical`；要求基于契约的独立断言与按根因确认的行为红 → 绿证据 | SOP §4.A；协作 §9.A |

## 7. 回滚 playbook（按已到达的点）

| 状态 | 回滚 | 风险 |
|---|---|---|
| 本地工作树，未提交 | `git checkout -- <file>` / 重编辑 | 无 —— 可逆 |
| 已提交，未推送 | `git reset --hard HEAD~N` | **破坏性 —— 单独征求用户确认**（SOP §4.1） |
| 已推送 feature 分支（未合并） | `git revert <sha>` + push，或删远端分支（用户授权） | 非改写 |
| PR 已创建，未合并 | 在授权范围内追加修复提交或关闭 PR | 保留审查历史，不 reset 目标 |
| 已合目标 PR | 通过新 revert PR 回滚，并覆盖所需回流 | 禁止强推；远端动作须有授权 |
| 已部署到生产 | 部署旧 binary + `git revert` + 新 commit（见 `docs/runbooks/`）；**先报告用户** | 高风险；不自动允许 |
| closeout 后发现设计错误（非 bug） | revert closeout commit + 把 design 拉回 draft + 修复 + 重跑 design review | 罕见；reviewer 本应抓到 |

## 8. 参考

- 模式 + 角色 + 强制输入：`claude-code-sop-collaboration.md §1 / §2 / §4`
- 任务卡约定：`claude-code-sop-collaboration.md §4.1`
- §4.5 design pre-review 触发 / §4.6 合并确认点 / §4.7 worktree：`claude-code-sop-collaboration.md`
- 评审框架 + 收敛 + subagent 卸载：`claude-code-sop-collaboration.md §9 / §10.A`
- 功能清单 + 测试 SOP + Bug SOP + Spike + closeout 自审 + 依赖合法性：`project-delivery-sop.md §5/§6/§12/§13/§14/§9`
- 模型分级：`model-tier-strategy.md`
- review 桥（envelope schema / verdict_factors）：ccsop review MCP（`mcp/codex-review`）

启动前读项目 SOP §9.A：显式 profile 或已核验旧路由、任务分支契约、基线与回流证据。
非法基线须报前置条件失败，只有合法且低于阈值的改动可 EXEMPT；
旧版 skipped 按 §9.A 保留完整目标证据。

DeepSeek 评审：`claude-code-sop-collaboration.md §1.D` 定义全部阶段覆盖及 fix 会话迁移。`[review.deepseek]` 独立配置 model/effort，默认 context 估算分母为 `828000`；status 展示 `review_deepseek`。既有 Codex/Claude tier 不控制它。Provider 失败需显式恢复，不静默回退 Claude。
