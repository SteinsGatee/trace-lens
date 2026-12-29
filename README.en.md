[![Trace Lens](banner.svg)](https://steinsgatee.github.io/trace-lens/?lang=en)

**Where did an agent run spend its time?** Drop in a log. The headline gives you the answer, and the timeline shows parallel work, idle time and failures.

**[Open the tool](https://steinsgatee.github.io/trace-lens/?lang=en)** · [中文](README.md)

[![Timeline of the example run. Write the product summary took 34% of the run](preview-en.png)](https://steinsgatee.github.io/trace-lens/?lang=en)

## What it reads

| Format | Notes |
| :-- | :-- |
| Your own JSONL | One step per line, with a name and a duration in milliseconds |
| OpenTelemetry | OTLP JSON with `resourceSpans`. Child spans are indented, tokens come from `gen_ai.usage` |
| Claude Code | Session files under `~/.claude/projects/`. Model replies and tool calls are separate steps |
| Chrome Trace | X events and B/E pairs in `traceEvents` |

The format is detected for you. Files are read in the browser and never uploaded.

## What it shows

- **The finding.** The headline names the slowest step. If step names repeat, it names the kind that took the most time in total. If the run was mostly idle, it says so.
- **The whole run.** Drag across a stretch to zoom in.
- **Overlap and idle time.** “Saved by overlap” is the sum of all steps minus the time anything was running. “Hide idle time” folds the gaps.
- **Totals by name.** Time and failures for each tool and model.
- **Copy summary.** A Markdown table, ready to paste into an issue.

## Write your own log

```jsonl
{"name":"plan","duration_ms":400,"tokens":320}
{"name":"inventory","start_ms":400,"duration_ms":900,"status":"error"}
{"name":"pricing","start_ms":400,"duration_ms":620,"tokens":155}
```

The last two steps start together, so the run takes 1,300 ms, not the 1,920 ms you get by adding them up.

| Field | Meaning |
| :-- | :-- |
| `name` | Step name, required |
| `duration_ms` | Duration, required |
| `start_ms` | Start time. Without it, the step begins where the previous line ended |
| `status` | `error` or `failed` marks a failure |
| `tokens` | Tokens used by this step |
| `id`, `parent_id` | Parent and child steps, shown indented |

## How the numbers are counted

- A parent step already contains its children, so the slowest step, totals and busy time count only the innermost steps.
- When a parent and its children both report tokens, the larger figure is used, so nothing is counted twice.
- Claude Code durations come from timestamps. A reply starts when the message it answers was written. A tool call runs until its result arrives. Only output tokens are counted.

## Run it locally

Download [index.html](index.html) and open it. It is a single file and works offline. The tests need Node.js 20 or later.

```sh
node --test
```
