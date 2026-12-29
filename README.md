[![Trace Lens](banner.svg)](https://steinsgatee.github.io/trace-lens/)

**一轮 Agent 任务慢在哪里？** 把日志拖进来，标题直接给出结论，时间线上能看到并行、空闲和失败。

Where did an agent run spend its time? Drop in a log and the headline tells you.

**[打开工具](https://steinsgatee.github.io/trace-lens/)** · [English](README.en.md)

[![示例记录的时间线，生成商品摘要最慢，占全程 34%](preview.png)](https://steinsgatee.github.io/trace-lens/)

## 支持的记录

| 格式 | 说明 |
| :-- | :-- |
| 自己写的 JSONL | 每行一步，写名称和毫秒耗时 |
| OpenTelemetry | 含 `resourceSpans` 的 OTLP JSON，按父子关系缩进，用量取自 `gen_ai.usage` |
| Claude Code | `~/.claude/projects/` 下的会话文件，模型回复和工具调用各算一步 |
| Chrome Trace | `traceEvents` 里的 X 事件，以及成对的 B、E 事件 |

格式自动识别。文件只在浏览器里读取，不会上传。

## 能看到什么

- **结论**。标题写明最慢的一步。同名步骤多次出现时，改写哪一类合计用时最多。大部分时间空闲时，直接写空闲占多少。
- **全程缩略图**。拖选一段就能放大。
- **并行和空闲**。「并行省下」等于各步耗时之和减去实际忙碌的时间。「收起空闲」会折叠没有任务在跑的时段。
- **按名称合计**。看每类工具和模型调用各花了多少时间，失败几次。
- **复制摘要**。得到一张 Markdown 表格，可以直接贴进 issue。

## 自己写记录

```jsonl
{"name":"plan","duration_ms":400,"tokens":320}
{"name":"inventory","start_ms":400,"duration_ms":900,"status":"error"}
{"name":"pricing","start_ms":400,"duration_ms":620,"tokens":155}
```

后两步同时开始，所以全程是 1,300 毫秒，不是三步相加的 1,920 毫秒。

| 字段 | 含义 |
| :-- | :-- |
| `name` | 步骤名称，必填 |
| `duration_ms` | 耗时，必填 |
| `start_ms` | 开始时间，不写就接在上一行之后 |
| `status` | `error` 或 `failed` 表示失败 |
| `tokens` | 这一步的用量 |
| `id`、`parent_id` | 父子关系，用来缩进 |

## 数字怎么算

- 父步骤的耗时已经包含子步骤，所以最慢一步、合计和忙碌时间只统计最底层的步骤。
- 父步骤和子步骤都有 tokens 时，取较大的一个，避免重复计算。
- Claude Code 的耗时由时间戳推算。模型回复从它所回应的消息算起，工具调用从发出算到结果返回。tokens 只统计输出。

## 本地使用

下载 [index.html](index.html)，用浏览器打开即可。只有这一个文件，断网也能用。运行测试需要 Node.js 20 或更高版本。

```sh
node --test
```
