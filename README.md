# jd-qiandao

一个给 AI Agent 用的京东签到 skill：签到、做完全部免费浏览任务、领掉免费抽奖机会并抽完，然后按接口和京豆明细核验到账。

不是又一个爬虫脚本。这里大部分内容是**失败记录**——哪种点击会被风控吃掉、哪个回读会假阳性、哪条路试了六种姿势仍然是 0。目的是让下一个 Agent 不用重走一遍。

## 为什么是 skill 而不是脚本

签到本身只有一次点击。真正费时的是判断：点了到底生效没有、按钮变灰算不算数、页面说「成功」要不要信、某条任务三轮不动是脚本写错了还是服务端不认。

这些判断写成 skill，Agent 每次读到的都是同一套判据，而不是临场发挥。仓库里同时保留了 Playwright 脚本（`scripts/`），但那是通道 B——它依赖 profile 拷贝和本地 CDP，环境一变就断；通道 A 只需要一个已登录的标签页。

## 能做什么

| 模块 | 状态 | 可验证性 |
|---|---|---|
| 签到 + 连签 | 稳定，幂等 | 强（接口 `completionFlag`） |
| 抽屉「今日任务」免费浏览 | 可做，13/13 到账记录在案 | 中（`completionCnt` 回读，有延迟） |
| 互动中心免费抽奖机会 + 转盘 | 稳定，一次点中就中 | 强（次数、奖品、明细） |
| 互动中心独立浏览任务 | 本机环境不计入 | 弱，见 `references/known-limits.md` |

不动：红包抢券、价保、评价晒单、下单购物。

## 用法

给 Agent 装上这个目录，然后说「签到」。触发词、前置门禁、五个阶段的流程都在 `SKILL.md`。

Playwright 通道：

```bash
node scripts/sign.mjs status      # 只读：签到状态 / 余额 / 任务进度
node scripts/sign.mjs sign        # 签到，已签自动跳过
node scripts/sign.mjs interact    # 互动中心签到
node scripts/sign.mjs all
```

定时跑见 `examples/cron-prompt.md`——里面是完整 prompt，不是一句「每天签到」，判据和降级规则都写死了。

## 三条必须知道的

1. **首页有风控遮罩** `div.jd-main-risk-fallback`，铺满视口 z-index 2000。坐标点击不报错也没反应。只能用页面内 `el.click()`。
2. **状态只认接口或余额**。按钮变灰、toast、数字跳一下都可能是本地动画。细节在 `references/verification.md`。
3. **点击后立刻回读必然假阳性**，旧 class 还在树上。固定 ≥2.5 秒后再读，且只认 `completionCnt` 增量。

## 脱敏

仓库里没有 Cookie、Token、密码、手机号、完整 pin。

- 账号用 `{{JD_PHONE}}` / `{{JD_PASSWORD}}` 占位，定时任务模板里同样。
- 京豆余额、券面额这类数字保留——它们是判据的一部分，去掉就读不懂战例。
- 标签页 id、本地绝对路径不写死。

## 结构

```
SKILL.md                         主文件：门禁、五阶段流程、约束
references/
  entry-and-selectors.md         入口 URL、抽屉 DOM、选择器、遮罩特征
  api-playbook.md                接口字段 + hook 抓包
  agent-browser.md              浏览器内操作层与坑清单
  verification.md                证据分级与报告用词
  known-limits.md                已知受限，附排除过程
  rules-2026.md                  规则快照
  journal.md                     战例（含被推翻的结论）
  browser-setup.md               profile 与登录
  execution.md                   脚本通道的调用链
examples/
  cron-prompt.md                 定时任务 prompt 模板
scripts/                         Playwright 执行器
```

## 时效

选择器基于 2026-11-20 的抽屉结构、2026-11-25 的转盘结构。平台改版后先怀疑这些锚点，重新定位再回填 `references/`，别硬套。

## License

MIT。
