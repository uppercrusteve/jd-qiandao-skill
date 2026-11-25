# 执行手册（工具级调用链）

面向"要亲手跑一遍"的 Agent。所有命令都在 `scripts/` 目录下执行。

## 0. 准备

```bash
# 依赖：playwright（找本机已有的即可，不必装到这个目录）
export PLAYWRIGHT_MODULE=/path/to/node_modules/playwright/index.mjs

# profile：默认 ~/.jd/qiandao-profile
./scripts/profile.sh            # 从日常 Chrome 最小拷贝（见 browser-setup.md）
```

自检：

```bash
node scripts/sign.mjs status
```

- 返回里有 `before.sign.known: true` → 登录态有效、接口通了
- 返回 `NOT_LOGGED_IN` → 停手，请用户登录（话术见 SKILL.md）
- 返回 `DRAWER_NOT_OPEN` → 抽屉没开起来，多半降级；**不要立刻重跑**，等 5~10 分钟

## 1. 查状态（只读）

```bash
node scripts/sign.mjs status
```

内部调用链：

1. `launchPersistentContext(profile, { channel:'chrome', ignoreDefaultArgs:['--use-mock-keychain'], headless:true })`
2. `page.goto('https://www.jd.com/')`
3. `waitForSelector('.checkin_entry')` → `el.click()`（页面内派发）
4. `waitForSelector('.task-row, .sign-in-panel')`
5. 旁听响应：`pc_interact_querySignDetail` / `queryInteractiveInfo` / `queryMyAccountInfo`
6. 解析成 `{ beans, sign{...}, tasks[] }` 输出

耗时：约 12~20 秒。

## 2. 签到

```bash
node scripts/sign.mjs sign
```

1. 先读 `sign.completionFlag`；已签 → `{skipped:true}` 直接返回（不点）
2. 读 `.sign-in-panel__action` 文案；匹配 `已领取|已签到|已完成` → 返回 skipped
3. `el.click()` 派发
4. 等 3.5s → `recover('.pc-component-drawer-open')`（有降级就刷新）
5. **重开抽屉**重新拉接口，用 `completionFlag` 复核

耗时：约 20~30 秒（含一次重开抽屉）。

## 4. 互动中心签到

```bash
node scripts/sign.mjs interact
```

1. `goto('https://interact.jd.com/')` → 等 4.5s
2. 读 `#bean-sign-component`：`.node.prev/.current`、`.btn` 是否存在、是否有「前方拥堵」
3. 降级 → `recover('#bean-sign-component')`，最多 `--retry` 次
4. 仍降级 → `{ok:false, reason:'组件降级…'}`，停
5. 正常 → `el.click()` 点 `.btn` → 4s 后读 `.node.current`

耗时：约 15 秒（正常）／约 40 秒（降级 + 3 次刷新）。

## 5. 全流程

```bash
node scripts/sign.mjs all > runs/$(date +%F)/all.json 2> runs/$(date +%F)/all.log
```

顺序：`status → sign → interact`。任一阶段失败不影响后续阶段，最终一次性输出 JSON。

## 6. 落盘

```
runs/YYYY-MM-DD/
  all.json      # 结构化结果（可直接喂给报告）
  all.log       # 人读的过程日志（stderr：每次点击、每次刷新）
```

`.log` 里每行前缀含义：`⟳` 表示触发了自动刷新，`浏览xxx n/m` 表示第 n 次尝试。

## 常见失败的处置顺序

1. **`NOT_LOGGED_IN`** → 让用户登录那个 profile，别自己想办法
2. **`CHECKIN_ENTRY_NOT_FOUND`** → 首页改版或降级；先 `goto` 一次 `https://www.jd.com/` 手动确认 `#checkin_entry` 在不在
3. **`DRAWER_NOT_OPEN`** → 降级；等一会儿，或换 `https://bean.jd.com/myJingBean/list` 走组件签到
4. **接口没返回 `completionFlag`** → 报「不确定」，别谎称已签
5. **签到点了但 `completionFlag` 仍 false** → 只可能两种：点击没落到按钮（检查 `.sign-in-panel__action` 是否被改成图片）、或服务端拒了（看 `querySignDetail` 有没有重新发请求）

## 时间与 token 预期

| 动作 | 耗时 | 说明 |
|---|---|---|
| `status` | 15s | 一次页面加载 |
| `sign` | 25s | 含复核 |
| `interact` | 15~40s | 看降级 |
| `all` | 4min | 不含人工确认 |
