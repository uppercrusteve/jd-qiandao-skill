# 接口手册与抓取套路

## 一、原则

签名（`h5st`）是动态的，且随页面版本变。**永远让页面自己发请求，我们只旁听响应**，不自己构造 `api.m.jd.com`。早期试过手拼 body，一律 `code:999`。

## 二、接口表

都在 `https://api.m.jd.com/`，`functionId` 在 query，业务参数在 `body`（JSON 字符串）。

| functionId | 类型 | 关键返回 |
|---|---|---|
| `pc_interact_querySignDetail` | 读 | `completionFlag`、`signedInDays`、`signCycleDays`、`signInfoPeerDayList[]`、`encryptAssignmentId` |
| `pc_interact_queryInteractiveInfo` | 读 | `assignmentDetailList[]`：`assignmentName`、`assignmentTimesLimit`、`completionCnt`、`completionFlag`、`taskList[]{status,itemId,name,url}`、`rewardsList[]` |
| `pc_interact_queryMyAccountInfo` | 读 | `jingDouTotalAmount`、`jingDouExpiryReminderText` |
| `pc_interact_doInteractiveAssignment` | 写 | `completionCnt`、`assignmentTimesLimit`、`successRewardList[]` |
| `BEAN_BALANCE` | 读 | `data.balance` |
| `BEAN_EXPIRED_DETAILS` | 读 | 过期提醒 |

`doInteractiveAssignment` 抓包原文：

```json
{"encryptAssignmentId":"KXAXD8LdwAYRYPiuJgSFGfRgjtz","assignmentType":1,"itemId":"2202201313","actionType":1}
```

`actionType:1` = 上报一次浏览。**`code:0` 不代表成功**：返回 `completionCnt: null` 且 `successRewardList: []` 就是没计入。

## 三、读任务池

```js
// 1. 挂钩
await ev(`(function(){
  window.__full = [];
  var of = window.fetch;
  window.fetch = function(u){
    var p = of.apply(this, arguments);
    try {
      if (/Interactive/.test(String(u))) p.then(function(r){
        r.clone().text().then(function(t){ window.__full.push(t); });
      });
    } catch(e){}
    return p;
  };
  return 'OK';})()`);

// 2. 重开抽屉触发请求
await ev(`document.querySelector('.bean-sign-in-drawer__close').click()`);
await ev(`new Promise(r=>setTimeout(r,800))`);
await ev(`document.querySelector('.checkin_entry').click()`);
await ev(`new Promise(r=>setTimeout(r,2200))`);

// 3. 解析
var raw = await ev(`window.__full[0] || ''`);
var list = JSON.parse(raw).data.assignmentDetailList;
var todo = list.filter(t => t.completionCnt < t.assignmentTimesLimit);
```

抽屉模块**经常复用缓存**、不重新请求，`__full` 会一直空。空就整页 reload 重来一次，还空就退回读 `.task-row__name` 文本 + 接口双校验。

## 四、核验一条任务

点按钮 → 新标签停 5~8 秒 → 回主 tab → 等 ≥2.5 秒 → 重跑第三节的挂钩与解析 → 比对 `completionCnt`。

涨了才算完成。3 轮不涨跳过，记 `受限`。

## 五、抽奖

抽奖在主 tab 内完成，次数是页面上可见的「剩余 N 次」，走 UI 判定即可，不需要抓包：

- 次数：`document.body.innerText.match(/剩余\s*(\d+)\s*次/)`
- 控件：`.pointer`
- 连抽：中奖弹窗内的「继续抽」

抽到 `剩余 0 次` 停手。奖品与京豆到账走明细核验。

## 六、hook 的边界

- 刷新即失效，必须重挂。
- 只挂需要的接口，别全量包 `fetch` 却不释放，久了会拖慢页面。
- 主 tab 的钩子抓不到子标签的请求（见 `agent-browser.md` 第五节）。
- `performance.getEntriesByType('resource')` 只记录静态资源，XHR 不在里面，别拿它找接口。
