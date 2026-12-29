// node --test
// The page is a single file, so the tests load the block between <core> and </core>.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

const page = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const core = page.split('// <core>')[1].split('// </core>')[0];
const {parseTrace, summarize, byName, skipIdle, lanes, ms} = new Function(core + '\nreturn {parseTrace, summarize, byName, skipIdle, lanes, ms}')();
const lines = (...rows) => rows.map(r => JSON.stringify(r)).join('\n');

test('plain JSONL: a step without start_ms follows the previous line', () => {
  const {kind, steps} = parseTrace(lines(
    {name: 'plan', duration_ms: 400, tokens: 320},
    {name: 'inventory', start_ms: 400, duration_ms: 900, status: 'error'},
    {name: 'pricing', start_ms: 400, duration_ms: 620, tokens: 155}));
  const sum = summarize(steps);
  assert.equal(kind, 'JSON');
  assert.equal(sum.elapsed, 1300);
  assert.equal(sum.work, 1920);
  assert.equal(sum.saved, 620);
  assert.equal(sum.idle, 0);
  assert.equal(sum.errors, 1);
  assert.equal(sum.tokens, 475);
  assert.equal(sum.slow.name, 'inventory');
});

test('messages name the line or step that is wrong, in both languages', () => {
  assert.throws(() => parseTrace('{"name":"a","duration_ms":1}\n{oops'), e => /第 2 行/.test(e.message) && /Line 2/.test(e.en));
  assert.throws(() => parseTrace(lines({name: 'a', duration_ms: 1}, {duration_ms: 1})), e => /第 2 条/.test(e.message) && /Step 2/.test(e.en));
  assert.throws(() => parseTrace(lines({name: 'a', duration_ms: -1})), /时间无效/);
  assert.throws(() => parseTrace(lines({name: 'a', duration_ms: 1, tokens: 1.5})), /tokens/);
  assert.throws(() => parseTrace('  \n '), /空/);
  assert.throws(() => parseTrace('[]'), /没有找到/);
});

test('OpenTelemetry: nanoseconds keep their precision, parents are indented and not counted twice', () => {
  const t0 = 1790000000000000000n, at = n => String(t0 + BigInt(n));
  const {kind, steps} = parseTrace(JSON.stringify({resourceSpans: [{scopeSpans: [{spans: [
    {name: 'agent', spanId: 'a', startTimeUnixNano: at(0), endTimeUnixNano: at(5_000_250), attributes: [{key: 'gen_ai.usage.output_tokens', value: {intValue: '30'}}]},
    {name: 'chat', spanId: 'b', parentSpanId: 'a', startTimeUnixNano: at(1_000_000), endTimeUnixNano: at(3_000_000), attributes: [
      {key: 'gen_ai.usage.input_tokens', value: {intValue: '20'}}, {key: 'gen_ai.usage.output_tokens', value: {intValue: '10'}}]},
    {name: 'tool', spanId: 'c', parentSpanId: 'a', startTimeUnixNano: at(3_000_000), endTimeUnixNano: at(4_000_000), status: {code: 2}},
  ]}]}]}));
  const sum = summarize(steps);
  assert.equal(kind, 'OpenTelemetry');
  assert.equal(sum.elapsed, 5.00025);
  assert.deepEqual(steps.map(s => [s.name, s.depth, !!s.group, s.failed]), [['agent', 0, true, false], ['chat', 1, false, false], ['tool', 1, false, true]]);
  assert.equal(sum.tokens, 30);
  assert.equal(sum.slow.name, 'chat');
  assert.equal(sum.busy, 3);
});

test('Claude Code: one reply across several lines is one step, tools end at their result', () => {
  const at = s => new Date(Date.UTC(2026, 0, 1, 0, 0, s)).toISOString();
  const reply = (s, block) => ({type: 'assistant', timestamp: at(s), message: {id: 'm1', model: 'some-model', content: [block], usage: {output_tokens: 42}}});
  const {kind, steps} = parseTrace(lines(
    {type: 'mode', mode: 'x'},
    {type: 'user', timestamp: at(0), message: {role: 'user', content: 'hi'}},
    reply(3, {type: 'thinking', thinking: ''}),
    reply(4, {type: 'tool_use', id: 't1', name: 'Bash', input: {}}),
    reply(5, {type: 'tool_use', id: 't2', name: 'Read', input: {}}),
    reply(5, {type: 'tool_use', id: 't3', name: 'NeverFinished', input: {}}),
    {type: 'user', timestamp: at(6), message: {content: [{type: 'tool_result', tool_use_id: 't2', content: 'ok'}]}},
    {type: 'user', timestamp: at(9), message: {content: [{type: 'tool_result', tool_use_id: 't1', is_error: true, content: 'no'}]}}));
  assert.equal(kind, 'Claude Code');
  assert.deepEqual(steps.map(s => [s.name, s.duration, s.failed]), [['some-model', 5000, false], ['Bash', 5000, true], ['Read', 1000, false]]);
  assert.equal(summarize(steps).tokens, 42);
});

test('Claude Code: a reply starts when the message it answers was written, and calls say what they were for', () => {
  const at = s => new Date(Date.UTC(2026, 0, 1, 0, 0, s)).toISOString();
  const {steps} = parseTrace(lines(
    {type: 'user', uuid: 'u1', timestamp: at(0), message: {content: 'main'}},
    {type: 'user', uuid: 'u2', timestamp: at(8), message: {content: 'another branch'}},
    {type: 'assistant', uuid: 'a1', parentUuid: 'u1', timestamp: at(10), message: {id: 'm1', model: 'x', content: [
      {type: 'tool_use', id: 't1', name: 'Bash', input: {command: 'npm test\nmore', description: 'Run the tests'}},
      {type: 'tool_use', id: 't2', name: 'Read', input: {file_path: '/a/b/index.html'}}]}},
    {type: 'user', timestamp: at(12), message: {content: [{type: 'tool_result', tool_use_id: 't1'}, {type: 'tool_result', tool_use_id: 't2'}]}}));
  assert.deepEqual(steps.map(s => [s.name, s.duration, s.note]), [['x', 10000, undefined], ['Bash', 2000, 'Run the tests'], ['Read', 2000, 'index.html']]);
});

test('totals by name count leaves only, longest total first', () => {
  const {steps} = parseTrace(lines({name: 'run', id: 1, duration_ms: 100}, {name: 'tool', parent_id: 1, start_ms: 0, duration_ms: 30, status: 'failed'},
    {name: 'model', parent_id: 1, start_ms: 30, duration_ms: 50}, {name: 'tool', parent_id: 1, start_ms: 80, duration_ms: 25}));
  assert.deepEqual(byName(steps).map(g => [g.name, g.times, g.total, g.longest, g.failed]), [['tool', 2, 55, 30, 1], ['model', 1, 50, 50, 0]]);
});

test('Chrome Trace: X events and B/E pairs, nested by thread', () => {
  const {steps} = parseTrace(JSON.stringify({traceEvents: [
    {ph: 'M', name: 'thread_name'},
    {ph: 'B', name: 'outer', ts: 0, pid: 1, tid: 1}, {ph: 'X', name: 'inner', ts: 1000, dur: 2000, pid: 1, tid: 1},
    {ph: 'E', ts: 5000, pid: 1, tid: 1}, {ph: 'X', name: 'other thread', ts: 1000, dur: 1000, pid: 1, tid: 2}]}));
  assert.deepEqual(steps.map(s => [s.name, s.start, s.duration, s.depth]), [['outer', 0, 5, 0], ['inner', 1, 2, 1], ['other thread', 1, 1, 0]]);
  assert.throws(() => parseTrace(JSON.stringify([{ph: 'X', name: 'a', ts: 1}])), /dur/);
});

test('a circular parent link does not hang', () => {
  const {steps} = parseTrace(lines({name: 'a', id: 1, parent_id: 2, duration_ms: 1}, {name: 'b', id: 2, parent_id: 1, duration_ms: 1}));
  assert.equal(steps.length, 2);
  assert.ok(Number.isFinite(summarize(steps).elapsed));
});

test('hiding idle time keeps the order and removes only the gaps', () => {
  const {steps} = parseTrace(lines({name: 'a', start_ms: 0, duration_ms: 10}, {name: 'b', start_ms: 1000, duration_ms: 20}, {name: 'c', start_ms: 1010, duration_ms: 30}));
  const sum = summarize(steps), map = skipIdle(sum.stretches);
  assert.equal(sum.idle, 990);
  assert.equal(map.length, 50);
  assert.deepEqual([0, 5, 10, 500, 1000, 1040].map(map.at), [0, 5, 10, 10, 10, 50]);
});

test('parallel steps get separate lanes, and 50,000 steps stay fast', () => {
  const small = parseTrace(lines({name: 'a', start_ms: 0, duration_ms: 10}, {name: 'b', start_ms: 5, duration_ms: 10}, {name: 'c', start_ms: 12, duration_ms: 1})).steps;
  assert.deepEqual(lanes(small), [0, 1, 0]);
  const many = JSON.stringify(Array.from({length: 50_000}, (_, i) => ({name: 's' + i, start_ms: i, duration_ms: i % 90})));
  const before = performance.now(), {steps} = parseTrace(many);
  summarize(steps); lanes(steps);
  assert.ok(performance.now() - before < 2000);
});

test('durations read naturally', () => {
  assert.deepEqual([0, 0.5, 45.25, 680, 1830, 65_000, 3_720_000].map(ms), ['0 ms', '0.5 ms', '45.3 ms', '680 ms', '1.83 s', '1m 05s', '1h 02m']);
});
