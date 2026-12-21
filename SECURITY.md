# 安全与隐私

## 边界

- **默认不代登录**：`node scripts/sign.mjs login` 只弹窗口，由用户自己登录；不点获取验证码、不过滑块、不扫码。通道 A 下，只有用户主动提供账号密码且不介意时，Agent 才可在登录页代填，验证码/滑块仍由用户完成；凭据只存在会话里，不写进仓库。
- **不读 Cookie**：`scripts/profile.sh` 只做同机文件拷贝，让 Chrome 解开自己的库；不打印、不外传任何 Cookie 值。
- **不注入 Cookie**：不接受外部提供的 Cookie 串。
- **不刷接口**：不自行构造 `api.m.jd.com` 请求，不逆向/绕过 `h5st` 签名。
- **不多账户**：一个 profile 一个账户。

## 本地留存

- 登录态留在 profile 目录（默认 `~/.jd/qiandao-profile`），不进入仓库。**profile 快照本身含登录态**，不要提交、不要发给别人；`scripts/profile.sh` 只应在本机使用。
- `runs/` 下的运行记录只含任务名、计数、余额和命令输出，不含凭据值；报告里的 `profile` 字段是本机路径，贴 issue 前可自行删掉。
- `.gitignore` 已排除 `profile*/`、`runs/`、`node_modules/`、`*.log`、`*.png`、`.last-url`。`node scripts/check.mjs` 会检查已跟踪文件里没有 profile/runs/日志/截图等运行产物，以及文本中常见的凭据形态。

## 风险提示

自动化操作可能触及平台用户协议。本 Skill 的定位是**省掉每天手点十几下的重复劳动**，不是刷量工具。签到与任务都有每日上限，脚本不做绕过。

发现安全问题请开 issue，不要公开贴 Cookie 或订单截图。
