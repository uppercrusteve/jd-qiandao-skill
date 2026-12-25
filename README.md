# jd-qiandao

[![repo checks](https://github.com/uppercrusteve/jd-qiandao-skill/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/uppercrusteve/jd-qiandao-skill/actions/workflows/check.yml)
[![release](https://img.shields.io/github/v/release/uppercrusteve/jd-qiandao-skill?label=release)](https://github.com/uppercrusteve/jd-qiandao-skill/releases)
[![license](https://img.shields.io/github/license/uppercrusteve/jd-qiandao-skill)](./LICENSE)

**给 AI Agent 用的京东京豆签到 skill：签到、清完免费浏览任务、抽完免费抽奖机会，再按接口和京豆明细告诉你「到了没有」。**

给谁：每天都想领京豆、但不想重复手点的 Agent 用户。你负责登录；Agent 按固定判据执行，并如实报告哪些到账、哪些受限、哪些不确定。<br>
不解决：刷豆、抢券、价保、评价晒单、下单购物，也不承诺 100% 成功——京东改版或风控降级时，它会停手并说明原因。

**English TL;DR** — An agent skill (`SKILL.md` + `references/`) plus a small Playwright CLI for the daily JD.com Jingdou check-in: sign-in, free browse tasks, and free spins in the interactive center, with API/balance-level verification and documented failure modes. Channel A is an in-browser agent workflow; channel B only automates sign-in. JD's DOM and anti-bot behavior change: treat results as best-effort, not guaranteed. Detailed docs are in Chinese.

> **用 skills CLI 一键安装（第三方 CLI，直接从本 GitHub 仓库读取）**：`npx skills add uppercrusteve/jd-qiandao-skill`（需要 Node.js 22.20+；skills CLI 1.12.1 的 `--list` 已实测能发现 `jd-qiandao`）。skills CLI 会发送匿名使用遥测，对已确认公开的 GitHub 仓库上报仓库与 skill 标识（用于安装计数与榜单），设置 `DISABLE_TELEMETRY=1`（或 `DO_NOT_TRACK=1`）可关闭。安装后的目录与宿主加载以各 Agent/宿主自己的 skills 机制为准；也可以继续手动把本目录放进 Agent 的 skills 目录，或直接让 Agent 读 `SKILL.md`。

## 60 秒快速开始

两条通道，按手上的工具选一条。以下时间不含安装依赖与首次人工登录的等待。

### 通道 B · Playwright 脚本（只想自动签到）

需要 Node.js 18+，以及系统已安装的 Google Chrome。

```bash
npm install --no-save playwright   # 已有 Playwright 可跳过，见下方说明
node scripts/sign.mjs login        # 在弹出的窗口里手动登录京东；验证码/滑块由你完成
node scripts/sign.mjs status       # 只读自检：before.sign.known=true 表示接口已通
node scripts/sign.mjs sign         # 签到；已签自动跳过（幂等）
```

- 脚本通道覆盖 **首页签到 + 互动中心签到组件**（`interact` / `all`）。抽屉「今日任务」和转盘抽奖目前只有 Agent 浏览器通道 A 的流程，**不由脚本自动完成**。
- 已有 Playwright：设置 `PLAYWRIGHT_MODULE=/path/to/node_modules/playwright/index.mjs` 指向已有安装，见 [`references/execution.md`](./references/execution.md)。
- 想复用日常 Chrome 的登录态（macOS）：`./scripts/profile.sh` 只做同机最小拷贝（4 个文件，约 1.8MB），凭据不离开本机，详见 [`references/browser-setup.md`](./references/browser-setup.md)。
- 默认 profile 在 `~/.jd/qiandao-profile`；可用 `--profile=<dir>` 或 `JD_PROFILE` 改。需要无头以外的方式观察时加 `--headful`。

### 通道 A · Agent 浏览器（签到 + 任务 + 抽奖）

1. 把整个目录放进 Agent 能加载 skill 的位置（不同 harness 目录约定不同；也可以直接让它读 [`SKILL.md`](./SKILL.md)）。
2. 在 **Agent 控制的那个浏览器窗口** 打开并登录京东，验证码/滑块由你操作。
3. 对 Agent 说：「用 jd-qiandao 签到」。
4. 看最终汇总表：签到状态 / 获得京豆 / 任务 x/y / 抽奖次数与奖品 / 待处理事项。证据不足时，它应写「不确定」或「未计入」，而不是「已完成」。

通道 A 是 2.0.0 的主线。它不依赖 Playwright 或 profile 拷贝，只需要一个已登录的标签页；但需要 harness 能读页面 DOM、页面内派发点击、`evaluate` 和接管新标签。工具名与实测写法见 [`references/agent-browser.md`](./references/agent-browser.md)。

本地自检（不访问京东，只检查版本一致、文档链接、脚本语法和常见凭据形态）：

```bash
node scripts/check.mjs
```

## 它能做什么，不能保证什么

| 模块 | 谁来做 | 到账判据 | 实测记录（2026-11） |
|---|---|---|---|
| 首页抽屉签到 + 连签 | A；B 的 `status` / `sign` / `all` | 接口 `pc_interact_querySignDetail.completionFlag === true`；拿不到时只认余额/明细 | 已签时返回 `skipped` 已验证；规则快照记录当日 +28。**未签态**下 `.sign-in-panel__action` 的实际文案仍是待验证项，脚本用排除法兜底 |
| 抽屉「今日任务」免费浏览 | 仅 A（B 脚本未实现任务自动化） | 点击后 ≥2.5 秒回读接口 `completionCnt` 增量；单条 3 轮不涨判「受限」 | 2026-11-25 一次实测 13/13（余额 226→250，明细逐条 +2）；另有延迟到账与被限流的记录，**不保证每次做满** |
| 互动中心免费抽奖 | 仅 A | 剩余次数递减 + 「我的奖品」新增 + 明细条目「互动中心抽奖京豆」 | 2026-11-25 记录 `.pointer` 点击后次数 3→2→1→0；京豆奖品以收支明细为准 |
| 互动中心签到组件 | B 的 `interact` / `all`；A 同页 | A 仍以接口/明细为准；B 以组件显示「已签」或按钮消失作为较弱证据 | 2026-11-20 该组件服务端降级「前方拥堵」，刷新与重载无效，脚本如实返回 `ok:false`。不是每次可用 |
| 互动中心独立浏览任务 | 仅 A，每类试一次 | `completionCnt` 是否上涨 | 2026-11-25 本机环境多种姿势均 0/3，页面未发上报请求；记「受限」，见 [`known-limits.md`](./references/known-limits.md) |

**明确不做**：红包抢券、价保、评价晒单、下单购物；不点「立即购买 / 立即支付 / 续费 / 开通 / 分享」等非免费动作；不自行构造 `api.m.jd.com` 请求、不逆向 `h5st`、不绕过平台验证码/滑块/风控上限。

### 已验证与未验证

- **有记录的行为**：签到状态以接口字段为准；点击后等待 ≥2.5 秒再回读；风控遮罩存在时用页面内 `el.click()`；降级按模块范围判断；任务单条 3 轮封顶；不把按钮变灰、toast 或「成功」文案当作到账证据。证据、日期与推翻旧结论的过程都在 [`references/journal.md`](./references/journal.md)。
- **仍待验证**：未签态签到按钮文案、京豆频道组件与抽屉是否同一笔、任务上限是否随日期变化、PC 与京东 App 是否共享连签、换设备后互动中心浏览任务是否计数。清单见 journal 末尾。欢迎在 issue 里回报实测环境与结果。
- **CI 只做仓库自检**：`repo checks` 徽章代表版本一致、相对链接、Node 语法和常见凭据模式检查通过；它**不会登录京东，也不代表当天京东页面仍可用**。

## 三条必须知道的

1. **首页有风控遮罩** `div.jd-main-risk-fallback`，铺满视口、z-index 2000。坐标点击不报错也没反应，看起来像按钮坏了；通道 A 只能用页面内 `el.click()`，不要用坐标点击。
2. **状态只认接口、余额或明细**。按钮变灰、toast、数字跳一下都可能是本地动画。证据分级与报告用词见 [`references/verification.md`](./references/verification.md)。
3. **点击后立刻回读会假阳性**。旧 class 残留还在树上，固定等 ≥2.5 秒再读，任务只认 `completionCnt` 增量。到账可能有延迟，没涨不要连环重试。

## 兼容性与实测环境

| 环境 | 状态 | 说明 |
|---|---|---|
| 通道 A：Cherry Studio 的 `browser` 能力（CDP，`tab.evaluate` / `listTabs` / `getTab`） | 仓库记录中已实测 | 2.0.0 主线；写法与坑见 [`references/agent-browser.md`](./references/agent-browser.md) |
| 通道 B：macOS + 系统 Google Chrome + Playwright（Node ESM） | 仓库记录中已实测 | `scripts/sign.mjs`、`scripts/open-browser.mjs`、`scripts/profile.sh`；登录态复用见 [`references/browser-setup.md`](./references/browser-setup.md) |
| 其他 harness（Claude Code、Codex、DSH 等） | 未逐一实测 | `SKILL.md` 是普通 Markdown + YAML frontmatter，可被能读取 skill 的 Agent 使用；若工具名不同，需按 `agent-browser.md` 映射到你自己的页面 `evaluate` / 标签接口。通道 B 与 harness 无关，只要 Node + Playwright |
| Windows / Linux | 部分 | `scripts/profile.sh` 是 bash 且默认 macOS Chrome 路径；可改用 `node scripts/sign.mjs login` 新建独立 profile，或设置 `SRC`/`DST`、`--profile=`、`JD_PROFILE`。其他系统的密钥环/Chrome 行为未逐一实测 |
| 没有系统 Chrome | 未作为默认路径验证 | 可安装 Playwright Chromium 后设置 `JD_CHANNEL=chromium` 再运行；默认走 `channel: "chrome"` |

## 常见问题（FAQ）

**明明日常 Chrome 已登录，为什么 `status` 返回 `NOT_LOGGED_IN`？**<br>
登录态跟着 profile 走，日常 Chrome 和脚本 profile 不通用。先确认日常 Chrome 打开 jd.com 仍显示昵称；如果它也要求重登，说明服务端会话已失效。处理：用 `node scripts/sign.mjs login` 在脚本 profile 里重新登录，或重登日常 Chrome 后再跑 `scripts/profile.sh`。

**`DRAWER_NOT_OPEN` 或页面提示「前方拥堵 / 当前页面异常」怎么办？**<br>
多半是页面降级或被风控限流。等 5–10 分钟再试，不要连环重跑。若抽屉能打开但找不到签到按钮，`sign` 会自动回退到京豆频道组件（也可用 `--via=bean` 强制走它）；那条路只有余额变化能作证，脚本会标 `verified: balance` 或 `none`。若连抽屉都打不开，可先人工处理：`node scripts/open-browser.mjs --no-drawer --url=https://bean.jd.com/myJingBean/list`（`--profile=<dir>` 需与之前一致）。`interact` 遇到服务端降级会返回 `ok:false`，这是真实结果，不是脚本假装成功。

**为什么点了按钮、页面也弹了提示，还是报「不确定」？**<br>
按钮变灰、数字跳动、弹窗文案都可能只是本地动画。只有接口字段、京豆余额变化 + 收支明细条目才算强证据；拿不到就写不确定。这正是本 skill 存在的理由，不是多疑。

**浏览任务要停多久，为什么有时不计入？**<br>
页面文案要求停留 ≥5 秒；到账可能是分钟级，也受账户当天风控量影响。复核前固定等 ≥2.5 秒，只看 `completionCnt` 是否 +1；单条连续 3 轮不涨就跳过记「受限」，同一 URL 重复打开不计数，反复点只会让风控更重。

**会不会触发风控或封号？**<br>
无法保证。自动化操作可能触及平台用户协议；本 skill 的定位是省掉每天手点的重复劳动，不是刷量工具。建议每天低频一次、重试封顶；出现验证码、滑块、短信或账号异常立即停手由用户接管。仓库记录里，一天内反复跑十几轮曾导致会话被平台注销、首页出现风控页。

**能领多少京豆？**<br>
规则快照（2026-11-20）：签到页面首日显示 +28；第 3 天「最高 +188」、第 7 天「最高 +888」——「最高」是区间上限，不是保底。100 京豆抵 1 元，获取后 180 天有效。任务与奖励每日可能调整，实际以你账号当日页面和接口为准，见 [`references/rules-2026.md`](./references/rules-2026.md)。

**支持多个京东账号或手机 App 吗？**<br>
一个 profile 对应一个账号，流程只覆盖 PC 网页端。PC 与京东 App 是否共享连签天数尚未验证。

**会把我的 Cookie、密码或手机号上传到哪里吗？**<br>
没有上传服务。脚本在本机运行，登录态只留在本机 profile 目录（默认 `~/.jd/qiandao-profile`，已被 `.gitignore` 排除）；仓库里不含任何真实凭据。默认不代登录：`login` 只开窗口等你自己登。通道 A 下若你主动提供账号密码且不介意，Agent 可代填后由你完成验证码；凭据只存在会话里，不写进仓库。profile 快照本身含登录态，不要提交或发给别人。详见 [`SECURITY.md`](./SECURITY.md)。

## 参与贡献与反馈

- **遇到问题 / 想报兼容性结果**：请开 [GitHub Issue](https://github.com/uppercrusteve/jd-qiandao-skill/issues)。写清系统与 Node/Playwright 版本、通道 A 还是 B、完整命令、日期、脱敏后的输出或报错 JSON；附截图请打码。**不要贴 Cookie、Token、密码、完整手机号、订单号或收货地址。**
- **最有价值的贡献**：回报 [`references/journal.md`](./references/journal.md) 末尾的待验证项，尤其是未签态签到、换环境后的互动中心任务是否计数、其他 harness 的适配结果。
- **改脚本或文档**：先跑 `node scripts/check.mjs`；判据、重试上限和脱敏约束见 [`CONTRIBUTING.md`](./CONTRIBUTING.md)。行为变化请同步更新 `references/journal.md` 与 `CHANGELOG.md`，被推翻的旧结论标注而不是删除。
- 如果这个 skill 帮你省了每天的手点，欢迎点 Star；需要按自己的页面结构改 selector 或补充战例，欢迎 fork。

## 时效、版本与许可

- 当前版本 **2.0.0**：`SKILL.md` frontmatter、`CHANGELOG.md` 与 [v2.0.0 Release](https://github.com/uppercrusteve/jd-qiandao-skill/releases/tag/v2.0.0) 对齐；仓库没有 npm 包元数据，不另行编造。
- 最近维护检查（2026-12-26）：`node scripts/check.mjs` 与 CI 通过；skills CLI 仍可从本仓库发现 `jd-qiandao`；未改运行时脚本、未发新版本。skills.sh 的目录页当前仍显示未收录占位内容、计数徽章尚无数据，因此这里只给 `skills` CLI 命令，不放失效的目录链接或徽章。
- 选择器基于 2026-11-20 的抽屉结构、2026-11-25 的转盘结构；规则快照记于 2026-11-20。京东改版或大促后先怀疑这些锚点，重新定位再回填 `references/`，别硬套。
- 许可：[MIT](./LICENSE)。

## 仓库结构

```text
SKILL.md                         主文件：门禁、五阶段流程、约束
references/
  entry-and-selectors.md         入口 URL、抽屉 DOM、选择器、遮罩特征
  api-playbook.md                接口字段 + hook 抓包
  agent-browser.md               通道 A：浏览器内操作层与坑清单
  verification.md                证据分级与报告用词
  known-limits.md                已知受限，附排除过程
  rules-2026.md                  规则快照
  journal.md                     战例与待验证清单（含被推翻的结论）
  browser-setup.md               profile 与登录（通道 B）
  execution.md                   通道 B 的调用链
examples/
  cron-prompt.md                 定时任务 prompt 模板（通道 A）
  cron.txt                       cron 调用示例
  playwright-profile.mcp.json    Playwright MCP 配置示例
scripts/
  sign.mjs                       通道 B：status / sign / interact / all / login
  open-browser.mjs               打开可见窗口交给人工操作
  profile.sh                     macOS Chrome 最小 profile 拷贝
  check.mjs                      无依赖仓库自检（CI 同款）
.github/workflows/check.yml      GitHub Actions：运行 scripts/check.mjs
CHANGELOG.md / CONTRIBUTING.md / SECURITY.md / LICENSE
```
