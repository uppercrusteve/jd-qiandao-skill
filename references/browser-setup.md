# 浏览器接入与登录态

本 Skill 只需要一件事：**一个已登录京东的浏览器上下文**。不注入 Cookie、不读密码库、不模拟 App。

## 一、四种接入方式

| 方式 | 登录态来源 | 适合 |
|---|---|---|
| **A 最小拷贝 profile**（默认，推荐） | 日常 Chrome 的 Cookie 库 | 不想让出焦点、要无人值守 |
| B 独立 profile | Agent 弹窗里现登 | 不想碰日常浏览器 |
| C Playwright 扩展 | 日常浏览器本身 | 需要和用户共用同一个浏览器 |
| D 桌面 GUI 自动化 | 无 | **不可用**，见第五节 |

## 二、方式 A：最小拷贝 profile（本 Skill 默认）

Chrome 136 起禁止在默认 `user-data-dir` 上开调试端口，所以不能直接接管正在运行的那个实例。可行做法是拷 4 个文件：

```bash
./scripts/profile.sh              # 默认目标 ~/.jd/qiandao-profile
SRC="自定义源" ./scripts/profile.sh
```

等价手工命令：

```bash
SRC="$HOME/Library/Application Support/Google/Chrome"
DST="$HOME/.jd/qiandao-profile"
mkdir -p "$DST/Default"
cp "$SRC/Local State"              "$DST/Local State"
cp "$SRC/Default/Cookies"          "$DST/Default/Cookies"
cp "$SRC/Default/Preferences"      "$DST/Default/Preferences"
cp "$SRC/Default/Secure Preferences" "$DST/Default/Secure Preferences"
```

约 1.8MB，不拷整个 1.2G 的 profile。

启动时必须满足两个条件，否则登录态一定失效：

```js
chromium.launchPersistentContext(dst, {
  channel: 'chrome',                            // ① 用系统真实 Chrome，解密走同一 Keychain 授权
  ignoreDefaultArgs: ['--use-mock-keychain'],   // ② 关键
  headless: true,                               // 可无头，不抢焦点
})
```

**踩坑记录（2026-11-17）**：漏掉 ② 时，70 条京东 Cookie 只解出 16 条新写入的，`thor` / `pin` 全部丢失，`home.jd.com` 仍 302 到登录页。加上后 70 条全部解开。

三个注意点：

- 这是**本地最小拷贝**：不读取、不打印、不外传任何 Cookie 值，只是让同一台机器的 Chrome 解开自己的库。与"Cookie 注入"是两回事。
- profile 是**快照**：日常浏览器里的登录变化不会同步过来。`thor` 过期（京东约 1 年）或用户改过密码后需要重新拷。
- 拷贝时机选浏览器空闲时；`Cookies-journal` 为 0 说明没有未落盘的 WAL，直接拷主库即可。

## 三、方式 B：独立 profile

```bash
node scripts/sign.mjs --headful --profile=~/.jd/qiandao-profile
```

第一次跑会弹出窗口，让用户**在那个窗口里**登录一次京东。之后 `--headful` 可以去掉。

常见误判：用户说"我明明登录着"，但那是他自己的 Chrome，和这个 profile 不通用。此时要说清"我用的是另一个浏览器窗口，登录态不通用"。

## 四、方式 C：Playwright 扩展模式

装 `playwright-browser-use` 类插件，复用日常浏览器。注意甄别：有些技能主打"登录态复用 / Cookie 注入"，**本 Skill 不采用 Cookie 注入**。

## 五、为什么不用桌面 GUI 自动化（computer-use）

实测（2026-11-17，macOS + Chrome）：对已登录的京东页面，辅助功能树**只暴露浏览器外壳**——地址栏、标签页、书签栏共 63 个节点，**页面正文一个都没有**；截图也不返回给 Agent。

签到模块的按钮是图片（`#bean-sign-component .btn > img`）或纯 JS 元素（`.checkin_entry`），**没有可读文字**给 GUI 自动化定位。这条路不可用。

补充：就算能截图定位，**坐标点击会被 `.jd-main-risk-fallback` 遮罩吃掉**（见 `entry-and-selectors.md` 第四节），而 GUI 自动化无法做"页面内派发"。

## 六、登录检查

| 信号 | 判定 |
|---|---|
| `home.jd.com` 302 → `passport.jd.com/new/login.aspx` | 未登录 |
| `home.jd.com/index.html` 且出现昵称 | 已登录 |
| `bean.jd.com/myJingBean/list` 302 → `passport.jd.com` | 未登录 |
| `www.jd.com` 右上角显示 `Fakeri_` 之类昵称 | 已登录 |

**每次运行开始必查一次**，结果先报给用户再动手。

## 七、隐私边界

- 不索取、不保存、不传输密码与 Cookie
- 会话留在本机 profile
- 验证码、滑块、扫码一律用户本人操作
- Agent 只做"检查登录态"和"未登录就停下来等"
