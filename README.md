# Trace Lens · Agent 执行时间线

一轮任务慢在哪里？把日志导入时间线，对照并行区间、耗时和失败步骤。

**[打开在线工具](https://steinsgatee.github.io/trace-lens/)**　·　[查看单文件源码](index.html)

## 试一遍

打开后先点「只看失败」，再展开红色的「查询库存」。取消筛选后，可以看到查询和读取商品目录同时开始，重试在超时之后发生。

点「最慢优先」按耗时重排，时间条仍按原来的开始时间定位。展开任意一行可以看到相对起止时间、单步用量和原始数据。

## 导入自己的记录

把文件拖进页面，或用「打开记录」选择 JSONL 或 JSON 数组。每一步至少有名称和耗时。

```jsonl
{"name":"plan","duration_ms":400,"tokens":320}
{"name":"inventory","start_ms":400,"duration_ms":900,"status":"error"}
{"name":"pricing","start_ms":400,"duration_ms":620,"tokens":155}
```

两次查询并行，所以这份记录耗时 **1,300 毫秒**。缺少 `start_ms` 时，当前步骤接在文件上一步的结束位置。`tokens` 是单步用量，未提供则计为 0。`error` 和 `failed` 标为失败。

也支持 Chrome Trace 的 `traceEvents` 数组。读取完整事件（`ph: "X"`），将 `ts`、`dur` 从微秒转成毫秒。筛选后最多渲染 500 步，摘要仍按全量记录计算。导出的 JSON 含最慢步骤名称，不含原始输入输出。

## 本地使用

下载仓库里的 `index.html`，在现代浏览器中直接打开。页面不依赖外部脚本，不用安装或登录，数据只在本地处理。
