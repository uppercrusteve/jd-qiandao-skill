# 定时任务 prompt 模板

给支持 cron 的 Agent（Cherry Studio / Claude Code + scheduler / 任意 scheduler + 会话）用。把 `{{SKILL_DIR}}`、`{{JD_PHONE}}`、`{{JD_PASSWORD}}` 换成自己的。

要点：**流程写死成阶段，判据写在 prompt 里而不是留给模型临场发挥**。

```text
京东每日签到 + 互动中心抽奖 + 全部免费浏览任务（使用 jd-qiandao skill）

## 前置
1. 读 {{SKILL_DIR}}/SKILL.md，按其中流程走。
2. 绑定已有标签页；未登录则用 {{JD_PHONE}} / {{JD_PASSWORD}} 登录（验证码、风控找用户接管）。
3. 首页有 div.jd-main-risk-fallback 遮罩，真实鼠标点击会被拦，必须用 el.click()。

## A. 签到（必做）
1. 打开 https://bean.jd.com/myJingBean/list 或首页 .checkin_entry。
2. 点 .checkin_entry 开抽屉，再 el.click() 点 .sign-in-panel__action。
3. 面板出现「已领取」= 成功。已签到则记录「已签到」继续 B。

## B. 浏览任务（全部做完，结构化自适应）
1. 核验套路：页面设 window.__full=[]；关抽屉 .bean-sign-in-drawer__close；点 .checkin_entry；
   等 2.2s；解析 window.__full[0] 的 data.assignmentDetailList[]，取
   assignmentName / completionCnt / assignmentTimesLimit。只信接口，不信 DOM 计数。
2. 过滤 completionCnt < assignmentTimesLimit 的条目逐个处理：
   - 点它的 .task-row__btn（不要自己拼 doInteractiveAssignment，h5st 会 999）。
   - 点击会新开标签页，不要用 goto 覆盖页面自选的落地页 URL。
   - 在新标签页停留 5~8s（3 秒一段），再回主 tab。
   - 回读前必须等 ≥2.5s，点击后立刻读会把旧 class 残留误判成 DONE。
   - 每轮回读接口确认 completionCnt 是否 +1；同一任务连续 3 轮不计数则跳过并记原因。
3. 入账有延迟，回读仍为 0 时多给 1~2 轮机会再判定。
4. 只做免费任务，不点购买 / 开通 / 分享 / 授权。

## C. 互动中心抽奖（能抽就抽满）
1. 打开 https://interact.jd.com/。「领取今日免费抽奖机会」按钮是 .undone 就先点掉。
2. 真实控件是 DIV.pointer，用 document.querySelector('.pointer').click()，不要点 img/svg 中心。
3. 弹窗出现「继续抽」就继续点，连抽到页内「剩余 0 次」。抽奖不扣京豆。
4. 任务行在 .list 的直接子 div，索引 0..5 为任务行（6 起是中奖记录）。
5. 实测这些互动中心浏览任务点击只开新标签、不发请求，completionCnt 恒为 0：
   每轮只试一次并记「受限」，不要死磕。

## D. 核验与汇总
1. 打开 https://bean.jd.com/myJingBean/list，读余额与当日明细，确认到账
   （签到约 +28，浏览每条 +2，抽奖另计）。
2. 输出表格：签到状态 / 获得京豆 / 任务完成情况（x/y） / 其他奖励 / 待处理事项。
3. 有验证码、滑块、短信、账号异常立即停止并提示用户接管。

## 浏览器操作注意
- REPL 顶层没有 setTimeout，等待写成 tab.evaluate(`new Promise(r=>setTimeout(r,3000))`)，单次 ≤3s。
- tab.screenshot 不存在（用 getScreenshot）；browser.getTabs 不存在（用 listTabs）。
- goto 后立刻 evaluate 常报 Inspected target navigated or closed，隔 ≥3s 再读。
- 模板字符串里不要用 /\n{2,}/g 字面量，改用 String.fromCharCode(10)。

## 降级规则
- 签到必须完成；抽屉任务尽力而为，单条 3 轮不涨就跳过；互动中心任务只试一次。
- 拿不到 queryInteractiveInfo 就退化为 .task-row__name 文本 + 接口双校验，都拿不到就只做签到与抽奖。
- 全程不超过 10 分钟，结束时保留京豆明细页供用户查看。
```

调度：每天 08:30 一次即可，超时 10 分钟。签到断签的代价远大于当天少做几条任务，宁可早跑。

```
30 8 * * *
```

别在同一天排多次：重复签到虽然幂等，但重复点任务会加重风控。
