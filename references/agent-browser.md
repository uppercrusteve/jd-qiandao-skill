# 浏览器内操作层（通道 A）

用 Agent 自带的浏览器控制（本仓库实测环境：Cherry Studio 的 `browser` 能力，底下是 CDP）。不依赖 Playwright、不依赖 profile 拷贝。

## 一、先绑定，再动手

```js
var tab = await browser.getTab();          // 绑定当前活动标签
var ev = (js) => tab.evaluate(js).then(r => ('result' in r ? r.result : r));
```

`tab` 上的 `evaluate` 返回可能是 `{result: ...}` 包装，必须解包，否则后面全是 `[object Object]`。

REPL 换 generation 后 `tab` / `ev` 失效，要重建。崩溃或重置也会清空，别指望变量跨会话。

## 二、没有 setTimeout，等待只能分段

REPL 顶层没有 `setTimeout`，机器人常见的 `await sleep(3000)` 直接报未定义。写进页面：

```js
await ev(`new Promise(r => setTimeout(r, 3000))`);
```

单次不超过 3 秒（工具调用有超时）。需要 8 秒就拆三次。

## 三、`goto` 之后不能立刻读

`tab.goto(url)` 返回时导航还没提交，紧接着 `evaluate` 常报：

```
AUTOMATION_FAILED: Inspected target navigated or closed
```

隔 ≥3 秒再读。京豆频道的首屏是空壳，先等两轮 3 秒，读出来才不是空白。

`goto` 只接受字符串，不接受 `{url}` 对象。

## 四、点击：元素派发，不用坐标

风控遮罩会吃掉真实鼠标事件（见 `entry-and-selectors.md`）。统一写：

```js
await ev(`document.querySelector('.checkin_entry').click()`);
```

鼠标事件局限时补一发合成事件：

```js
async function fire(sel) {
  return ev(`(function(){var el=document.querySelector(${JSON.stringify(sel)});
    if(!el) return 'MISS';
    ['mouseover','mousedown','mouseup','click'].forEach(function(t){
      el.dispatchEvent(new MouseEvent(t,{bubbles:true,cancelable:true,view:window}));
    });
    return 'FIRED';})()`);
}
```

## 五、新标签

点任务按钮会新开标签，落地页在**新标签**里加载。主 tab 上的钩子抓不到任何请求——请求发生在另一个文档里。

```js
var before = (await browser.listTabs()).length;
await fire('.task-row__btn');
// 2 秒后
var all = await browser.listTabs();
var added = all.slice(before);          // 新增的那些
var w = await browser.getTab({ tabId: added[0].id });
```

停留、滚动、钩子都放在 `w` 里做。做完 `await browser.getTab({ tabId: mainId })` 回主 tab。

`browser.listTabs()` 是唯一枚举方式，`browser.getTabs()` 不存在。`tab.screenshot()` 也不存在，用 `tab.getScreenshot()`。

标签会堆积。每轮结束可以留着不管，超过 30 个再关。

## 六、钩子抓接口

只对需要确认字段的接口用，抓完解析完就收，不长期挂着。

```js
await ev(`(function(){
  window.__rep = [];
  var of = window.fetch;
  window.fetch = function(){ try{ window.__rep.push({u:String(arguments[0])}); }catch(e){}
    return of.apply(this, arguments); };
  var oo = XMLHttpRequest.prototype.open, os = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function(m,u){ this.__u=u; return oo.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function(){
    var self=this;
    if(/Interactive|SignDetail/.test(String(self.__u)))
      self.addEventListener('load', function(){ window.__rep.push({u:self.__u, r:self.responseText}); });
    return os.apply(this, arguments);
  };
  return 'HOOKED';})()`);
```

刷新会清空 `window.__rep`，钩子本身也一起没了，得重挂。

解析时取 `window.__rep` 里第一条命中项的 `r`，`JSON.parse` 后进 `data.assignmentDetailList[]`。

## 七、坑清单

| 现象 | 原因 | 做法 |
|---|---|---|
| 点了没反应也不报错 | 风控遮罩 | 元素 `.click()`，先验 `elementFromPoint` |
| `evaluate` 报 navigated or closed | 导航未提交 | 隔 3s 再读 |
| 主 tab 钩子永远空 | 请求在子标签 | 钩子挂到子标签 |
| 点完立刻读到 DONE | 旧 class 残留 | ≥2.5s 后回读，或读接口 |
| `Invalid regular expression` | 模板字符串里写了 `/\n{2,}/g` | 用 `String.fromCharCode(10)` 拼 |
| 输出被截断 | 单次返回 >4000 字符 | 切片打印，或分段读 |
| 变量突然 undefined | REPL generation 变了 | 重建 `tab` / `ev` |

## 八、输出

每次操作只打印结论，不打印整页 `innerText`。要报告就截前 200 字符，Screenshot 用 `getScreenshot()` 留证。
