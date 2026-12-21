# 贡献

## 最有价值的贡献：补 `references/journal.md` 的待验证项

1. **未签态的签到按钮文案**：在没签过的日子里跑 `node scripts/sign.mjs sign`，把 `.sign-in-panel__action` 的实际文字记下来。脚本目前用正则兜底（非「已领取/已签到/已完成」才点）。
2. **京豆频道签到组件与抽屉是否同一笔**：在 `bean.jd.com/myJingBean/list` 点 `#bean-sign-component .btn`，看 `signedInDays` 是否同步。
3. **任务上限是否随日期变化**：连续几天记录 `assignmentTimesLimit`。
4. **手机端与 PC 端是否共享连签**：影响"PC 做不了就上手机"这条兜底建议。

## 不要提交

- Cookie、`Local State`、profile 目录
- 订单号、手机号、收货地址
- 截图里的个人信息（打码后再传）

## 改脚本

- 状态只认接口，DOM 只用来点。别用"按钮变灰"当完成证据。
- 降级判断必须限定模块范围（`recover(sel)`），不要读整页文案。
- 新增重试必须有上限，默认 3 次。
- 修改后跑一次 `node scripts/check.mjs`（版本一致/相对链接/语法/凭据形态），再按需手动跑 `node scripts/sign.mjs status --dry` 确认没把只读路径写成写路径。`check.mjs` 不访问京东，不能替代一次真实的 `status` 验证。
- 行为或限制有变化时同步更新 `references/journal.md` 与 `CHANGELOG.md`；被推翻的旧结论标注「已推翻」，不要删除。

## 环境兼容性反馈同样有价值

如果你在别的系统、Chrome 版本或 Agent harness 上跑过，欢迎开 [Issue](https://github.com/uppercrusteve/jd-qiandao-skill/issues) 回报：环境、通道 A/B、日期、脱敏后的结果、哪些步骤需要改工具名或选择器。请只贴脱敏后的输出，不要贴 Cookie、Token、密码、完整手机号、订单号或收货地址。
