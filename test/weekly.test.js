// This PC's week: transcript aggregation and the share-of-plan estimate. node's assert only.
// Run: node test/weekly.test.js
// Fixtures are synthetic transcripts in a temp directory; nothing under ~/.claude is read.
'use strict';
const assert = require('assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const weekly = require(path.join(ROOT, 'weekly.js'));
const W = weekly._internal;

const tests = [];
function test(name, fn) { tests.push({ name, fn }); }

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cuc-weekly-'));
const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;

function line(id, req, t, model, v) {
  return JSON.stringify({
    type: 'assistant', requestId: req, timestamp: new Date(t).toISOString(), cwd: '/work/alpha',
    message: { id, model, usage: { input_tokens: v[0], output_tokens: v[1], cache_creation_input_tokens: v[2], cache_read_input_tokens: v[3] } }
  });
}

test('weights follow the model price, cache reads count for little', () => {
  const v = { input: 1e6, output: 0, cache_creation: 0, cache_read: 0 };
  assert.equal(W.costOf('claude-opus-5-5', v), 4);
  assert.equal(W.costOf('claude-sonnet-5-5', v), 2);
  assert.equal(W.costOf('claude-opus-5-5', { input: 0, output: 0, cache_creation: 0, cache_read: 1e6 }), 0.2);
  assert.equal(W.modelLabel('claude-opus-5-5'), 'Opus 5.5');
  assert.equal(W.modelLabel('claude-sonnet-4-20250514'), 'Sonnet 4');
});

// A LOCAL MODEL HAS NO API PRICE. Until 1.54.0 any name the price table did not know fell to the
// Opus-class default, so a week of qwen runs through a gateway was priced as Opus in the
// API-equivalent total and the share estimate (the drive ring keeps that weight, below). The default is for an unknown CLAUDE
// model, which is the case it was written for
test('a model that is not Claude costs nothing, and an unknown Claude model still has a price', () => {
  const v = { input: 1e6, output: 0, cache_creation: 0, cache_read: 0 };
  assert.equal(W.costOf('qwen3.8:27b', v), 0, 'a local model');
  assert.equal(W.costOf('unknown', v), 0, 'a line with no model named');
  assert.equal(W.priceOf('llama-4-70b'), null);
  assert.deepEqual(W.priceOf('claude-zeta-9'), [5, 25, 0.5], 'a Claude model the table has not met');
  assert.equal(W.costOf('claude-zeta-9', v), 5);
  assert.equal(weekly.isClaude('Opus 5.5'), true, 'a display label is still a Claude name');
  assert.equal(weekly.isClaude('qwen3.8-27b-64k'), false);
  // the split by kind adds back up to the whole, in costParts' order
  const mix = { input: 1e6, output: 2e6, cache_creation: 3e6, cache_read: 4e6 };
  const parts = W.costParts('claude-opus-5-5', mix);
  assert.deepEqual(parts, [4, 40, 15, 0.8]);
  assert.ok(Math.abs(parts.reduce((a, b) => a + b, 0) - W.costOf('claude-opus-5-5', mix)) < 1e-9);
  assert.deepEqual(W.costParts('qwen3.8:27b', mix), [0, 0, 0, 0]);
});

// ...BUT A LOCAL MODEL ANSWERING IS STILL WORK, and the drive ring reads "is Claude Code busy", not
// "what did it cost". Weighed by costOf, a machine that only runs a local model would draw the
// mascot at rest while it works. workOf weighs an unpriced reply at the default rate, as every
// model was weighed before 1.54.0, and a priced one at exactly its cost
test('the drive ring weighs a local model as work even though it costs nothing', () => {
  const v = { input: 1e6, output: 1e6, cache_creation: 0, cache_read: 1e6 };
  assert.equal(W.costOf('qwen3.8:27b', v), 0);
  assert.equal(weekly.workOf('qwen3.8:27b', v), 5 + 25 + 0.5, 'a local reply weighed nothing in the ring');
  assert.equal(weekly.workOf('unknown', v), 5 + 25 + 0.5);
  for (const m of ['claude-opus-5-5', 'claude-sonnet-4-6', 'claude-haiku-4-5', 'claude-zeta-9']) {
    assert.equal(weekly.workOf(m, v), W.costOf(m, v), m + ' is weighed differently from its price');
  }
});

test('share is unknown until the account % has moved enough', () => {
  const r = Math.floor(Date.now() / 1000) + 86400;
  assert.equal(W.estimateRate([]).rate, null);
  assert.equal(W.estimateRate([{ t: 0, pct: 10, r, cost: 0 }, { t: HOUR, pct: 11, r, cost: 50 }]).rate, null);
});

test('the low ratio wins: intervals where others were busy only push the ratio up', () => {
  const r = 2e9;
  // true rate 0.1 %/$ : this PC alone spends 30$ -> +3%. Then others add 6% while this PC spends 30$
  const s = [
    { t: 0, pct: 10, r, cost: 0 },
    { t: HOUR, pct: 13, r, cost: 30 },        // alone: 3/30 = 0.1
    { t: 2 * HOUR, pct: 22, r, cost: 60 },    // shared: 9/30 = 0.3
    { t: 3 * HOUR, pct: 25, r, cost: 90 },    // alone: 0.1
    { t: 4 * HOUR, pct: 28, r, cost: 120 }    // alone: 0.1
  ];
  const e = W.estimateRate(s);
  assert.equal(e.n, 4);
  assert.equal(e.rough, false);
  assert.ok(Math.abs(e.rate - 0.1) < 1e-9);
});

// The floor of what somebody else spent. estimateRate throws these intervals away (dc has to be
// positive to form a ratio), which is right for a rate and is why nobody noticed the account was
// moving on its own. No rate goes into this one: it is addition over the readings
test('an interval where this PC spent nothing and the week moved is all somebody else', () => {
  const r = 2e9;
  const s = [
    { t: 0, pct: 10, r, cost: 100 },           // first reading: 10 points already gone, and this
                                               // PC had spent 100 by then, so those 10 are not claimed
    { t: HOUR, pct: 14, r, cost: 100 },        // +4 and this PC spent nothing: all theirs
    { t: 2 * HOUR, pct: 20, r, cost: 160 },    // this PC spent too: cannot be divided, not counted
    { t: 3 * HOUR, pct: 23, r, cost: 160 }     // +3 and nothing spent: theirs
  ];
  assert.equal(W.othersFloor(s, r, 23), 7);
});

// A PC switched off when the week rolled, or installed mid-week, reads a percentage that is
// already up before it has recorded anything. There is a reading to compare that against: the
// reset itself, where the account is at zero and this PC has spent nothing since it
test('what the week had already spent before this PC first looked is counted', () => {
  const r = Math.floor(Date.now() / 1000) + 3 * 86400;   // a live window, 4 days in
  // first reading: 40% gone and this PC has spent nothing at all. All of it is somebody else
  assert.equal(W.othersFloor([{ t: Date.now(), pct: 40, r, cost: 0 }], r, 40), 40);
  // same, but this PC had spent something by its first reading: the 40 cannot be divided
  assert.equal(W.othersFloor([{ t: Date.now(), pct: 40, r, cost: 120 }], r, 40), 0);
  // and nothing to say with no readings at all
  assert.equal(W.othersFloor([], r, 40), 0);
});

test('the floor is nothing without a window, and never more than the week', () => {
  const r = Math.floor(Date.now() / 1000) + 86400;
  const s = [{ t: Date.now(), pct: 10, r, cost: 5 }, { t: Date.now() + HOUR, pct: 90, r, cost: 5 }];
  assert.equal(W.othersFloor(s, null, 90), 0);     // no window: readings cannot be placed
  assert.equal(W.othersFloor(s, r, 50), 50);       // capped at what the account reports
});

test('readings from an earlier window are not counted into this one', () => {
  const r2 = Math.floor(Date.now() / 1000) + 86400;
  const r1 = r2 - 7 * 86400;
  // the week rolling over puts the percentage back down; pairing across it would read -87, and
  // counting last week's 90 into this week would be worse
  assert.equal(W.othersFloor([{ t: Date.now() - 8 * HOUR, pct: 90, r: r1, cost: 500 },
    { t: Date.now() - HOUR, pct: 3, r: r2, cost: 0 },
    { t: Date.now(), pct: 9, r: r2, cost: 0 }], r2, 9), 9);   // 0 -> 3 -> 9, all with no spend here
});

// Both bounds are read off intervals, and an interval is only usable where one side of it is
// still, so a long interval says less than two short ones. The poll is every 60s; a reading is
// kept whenever anything moved, and a run where nothing did is one row with its clock pushed on
test('a reading is kept whenever anything moved, and a quiet run stays one row', async () => {
  const r = Math.floor(Date.now() / 1000) + 86400;
  const kept = [];
  weekly.init({ load: () => [], save: (a) => { kept.length = 0; kept.push(...a); } });
  weekly.setProjectsDir(path.join(TMP, 'none'));       // no transcripts: cost stays 0 throughout
  await weekly.sample(40, r); await new Promise((f) => setTimeout(f, 40));
  await weekly.sample(40, r); await new Promise((f) => setTimeout(f, 40));   // nothing moved: folded
  await weekly.sample(41, r); await new Promise((f) => setTimeout(f, 40));   // the week moved: kept
  const s = W.getSamples();
  assert.equal(s.length, 2, 'rows: ' + s.length);
  assert.deepEqual(s.map((x) => x.pct), [40, 41]);
  assert.ok(kept.length === 2, 'the series was saved');
  // and the folded row carries the LATER clock, so the interval it closes is described exactly
  assert.ok(s[0].t <= s[1].t);
  W.setSamples([]);
});

// cost folds the four kinds together with the API price list, and the weekly limit is not spent
// in proportion to that list. The raw counts are what a weight per kind can be fitted from
test('a reading carries the raw token counts, four kinds per model', async () => {
  // outside TMP: two later tests scan TMP itself, and a fixture under it would join their counts
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cuc-kinds-'));
  const proj = path.join(dir, 'projects', 'work');
  fs.mkdirSync(proj, { recursive: true });
  const t = Date.now() - 2 * HOUR;
  fs.writeFileSync(path.join(proj, 's.jsonl'),
    line('m1', 'r1', t, 'claude-opus-5-5', [100, 20, 5, 9000]) + '\n');
  weekly.init({ load: () => [], save: () => {} });
  weekly.setProjectsDir(path.join(dir, 'projects'));
  W.setSamples([]);
  const r = Math.floor(Date.now() / 1000) + 86400;
  await weekly.sample(12, r); await new Promise((f) => setTimeout(f, 120));
  const s = W.getSamples();
  assert.equal(s.length, 1, 'rows: ' + s.length);
  assert.deepEqual(s[0].tk, { 'Opus 5.5': [100, 20, 5, 9000] });
  // and the same counts travel to the server, where the weights get fitted
  const w = weekly.windowTotals(r);
  assert.deepEqual(w.byModel['Opus 5.5'].kinds, [100, 20, 5, 9000]);
  W.setSamples([]);
  fs.rmSync(dir, { recursive: true, force: true });
});

// Reported 2026-11-20. A five-person account read 45% after the witnessed subtraction, which is
// $10.7 per point where every clean reading is $21.6 to $31.4. Both other bounds overstate when
// the series is short or the PC is never alone, and a ceiling is the one thing that catches it
test('no PC may claim to burn the week faster than any account ever has', () => {
  const C = W.CEILING_RATE;
  assert.ok(C.max_20x >= 0.0462, 'below the fastest ever measured: ' + C.max_20x);
  assert.ok(C.max_20x <= 0.06, 'so loose it binds on nothing: ' + C.max_20x);
  // the reported case: $483 of use, and the subtraction had left 45 of the account's 76
  assert.ok(483 * C.max_20x < 45, 'the ceiling has to bind here');
  assert.ok(Math.abs(483 * C.max_20x - 24) < 2, 'at: ' + (483 * C.max_20x).toFixed(1));
  // the 1.30.0 account, which had nobody outside its table: the ceiling must not touch it
  assert.ok(886.77 * C.max_20x > 41, 'it would invent people on an account that has none');
  // the tiers keep the reference rates' own ratios, so a Max 5x is not held to a Max 20x limit
  assert.ok(Math.abs(C.max_5x / C.max_20x - W.REFERENCE_RATE.max_5x / W.REFERENCE_RATE.max_20x) < 0.01);
});

test('the series holds a week at the poll cadence', () => {
  // 800 was a reading every ten minutes. At sixty seconds that is thirteen hours
  assert.ok(W.MAX_SAMPLES >= 10000, 'cap: ' + W.MAX_SAMPLES);
});

test('readings from different weekly windows are never paired', () => {
  const e = W.estimateRate([{ t: 0, pct: 90, r: 1e9, cost: 500 }, { t: HOUR, pct: 3, r: 1e9 + 7 * 86400, cost: 10 },
    { t: 2 * HOUR, pct: 7, r: 1e9 + 7 * 86400, cost: 50 }]);
  assert.equal(e.n, 1);
  assert.ok(Math.abs(e.rate - 0.1) < 1e-9);
  assert.equal(e.rough, true);
});

test('report: duplicate content-block lines count once, subagents are labelled by type', async () => {
  const proj = path.join(TMP, '-work-alpha');
  const sess = path.join(proj, 'sess1');
  fs.mkdirSync(path.join(sess, 'subagents'), { recursive: true });
  const now = Date.now();
  const t = now - 2 * HOUR;
  fs.writeFileSync(path.join(proj, 'sess1.jsonl'), [
    JSON.stringify({ type: 'user', timestamp: new Date(t).toISOString(), cwd: '/work/alpha', message: { role: 'user', content: 'build the weekly page' } }),
    line('m1', 'r1', t, 'claude-opus-5-5', [100, 10, 0, 0]),
    line('m1', 'r1', t, 'claude-opus-5-5', [100, 50, 0, 0]), // same response, output grew
    ''
  ].join('\n'));
  fs.writeFileSync(path.join(sess, 'subagents', 'agent-x.jsonl'), line('m2', 'r2', t, 'claude-sonnet-5-5', [200, 20, 0, 1000]) + '\n');
  fs.writeFileSync(path.join(sess, 'subagents', 'agent-x.meta.json'), JSON.stringify({ agentType: 'implementer' }));
  weekly.setProjectsDir(TMP);
  const r = await weekly.report({ used_percentage: 20, resets_at: Math.floor(now / 1000) + 86400 }, now);
  assert.equal(r.total.req, 2);
  assert.equal(r.total.input + r.total.output + r.total.cache_creation + r.total.cache_read, 150 + 1220);
  assert.deepEqual(r.kinds.map((k) => k.name).sort(), ['Main sessions', 'implementer']);
  assert.equal(r.projects[0].name, 'alpha');
  assert.equal(r.sessions[0].name, 'build the weekly page');
  assert.equal(r.days.length, 7);
  assert.equal(r.days.reduce((a, d) => a + d.tokens, 0), 1370);
  // no measured rate yet: the reference for the plan applies, capped at the account total
  assert.equal(r.plan.basis, 'reference');
  assert.ok(Math.abs(r.plan.share - r.plan.windowCost * W.REFERENCE_RATE.max_20x) < 1e-12);
});

// THE RECAP'S READING OF THE SAME PASS (weekly.js, detailOf). Asked for, it carries the week hour
// by hour, the agents with their run counts and the cost of each kind of token; not asked for, the
// sidebar's message carries none of it
test('report: the recap\'s detail is the same hours, by the hour, and only when asked', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cuc-detail-'));
  const proj = path.join(root, '-work-detail');
  const sess = path.join(proj, 'sessA');
  fs.mkdirSync(path.join(sess, 'subagents'), { recursive: true });
  const R = Math.floor(Date.now() / HOUR) * HOUR + 3 * DAY;      // a reset on the hour, ahead
  const from = R - 7 * DAY;
  fs.writeFileSync(path.join(proj, 'sessA.jsonl'), [
    line('d1', 'r1', from + 5 * 60e3, 'claude-opus-5-5', [1000, 100, 0, 0]),    // hour 0
    line('d2', 'r2', from + 2 * HOUR + 60e3, 'qwen3.8:27b', [500, 50, 0, 0]),  // hour 2, local
    ''
  ].join('\n'));
  for (const id of ['a1', 'a2']) {
    fs.writeFileSync(path.join(sess, 'subagents', 'agent-' + id + '.jsonl'),
      line('s' + id, 'rs' + id, from + 2 * HOUR + 120e3, 'claude-sonnet-5-5', [200, 0, 0, 0]) + '\n');
    fs.writeFileSync(path.join(sess, 'subagents', 'agent-' + id + '.meta.json'), JSON.stringify({ agentType: 'designer' }));
  }
  weekly.setProjectsDir(root);
  try {
    const sd = { used_percentage: 10, resets_at: R / 1000 };
    const plain = await weekly.report(sd, from + 3 * HOUR);
    assert.equal(plain.detail, undefined, 'the sidebar is not sent the recap\'s hours');
    const d = (await weekly.report(sd, from + 3 * HOUR, '', R, true)).detail;
    assert.equal(d.base, from, 'a reset on the hour: the window\'s first hour is its opening');
    assert.equal(d.hours.length, 2, 'two hours with tokens, and nothing for the empty one between');
    assert.deepEqual(d.hours[0], [0, 1100, Math.round(W.costOf('claude-opus-5-5', { input: 1000, output: 100, cache_creation: 0, cache_read: 0 }) * 100)]);
    assert.equal(d.hours[1][0], 2);
    assert.equal(d.hours[1][1], 550 + 400, 'the local hour still counts its tokens');
    // the agents, with what each RAN: one main session, two designer runs
    const main = d.agents.find((a) => a.key === 'main');
    const des = d.agents.find((a) => a.key === 'designer');
    assert.equal(main.runs, 1);
    assert.equal(des.runs, 2);
    assert.equal(main.local, 550, 'the main session\'s local tokens are counted as such');
    // a local model is a row of its own with every token local and no cost
    const q = d.models.find((m) => m.name === 'qwen3.8:27b');
    assert.equal(q.cost, 0);
    assert.equal(q.local, q.tokens);
    // and the four kinds carry a price, the local tokens in none of them
    const inp = d.types.find((t) => t.kind === 'input');
    assert.equal(inp.tokens, 1000 + 500 + 400);
    assert.equal(inp.local, false, 'input was priced in part, so it is not a local row');
    assert.ok(inp.cost > 0);
    assert.equal(d.types.find((t) => t.kind === 'cache_read').local, false, 'no tokens at all is not local');
  } finally {
    weekly.setProjectsDir(TMP);
  }
});

// A usage line from a folder of its own: a project is named by the first cwd its file carries
function lineIn(cwd, id, t, model, v) {
  return JSON.stringify(Object.assign(JSON.parse(line(id, id + '-req', t, model, v)), { cwd }));
}

// A RESET TWENTY MINUTES INTO ITS HOUR, which every other fixture of the recap's detail avoids by
// resetting on the hour. There the window's opening and its first whole hour are one moment, and
// counting the hours from the hour the window opened inside (floor, not ceil) passed every suite.
// Here they are forty minutes apart, so an index counted from the wrong hour is off by one
test('report: a reset at :20 counts the recap\'s hours from the first whole hour after it', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cuc-base-'));
  const proj = path.join(root, '-work-base');
  fs.mkdirSync(proj, { recursive: true });
  const R = Math.floor(Date.now() / HOUR) * HOUR + 3 * DAY + 20 * 60e3;   // ahead, at :20
  const from = R - 7 * DAY;
  fs.writeFileSync(path.join(proj, 'b1.jsonl'), [
    lineIn('/work/base', 'b0', from + 10 * 60e3, 'claude-opus-5-5', [700, 0, 0, 0]),   // the hour it opened in
    lineIn('/work/base', 'b1', from + 50 * 60e3, 'claude-opus-5-5', [100, 0, 0, 0]),   // first whole hour
    lineIn('/work/base', 'b2', from + 3 * HOUR, 'claude-opus-5-5', [300, 0, 0, 0]),    // two hours on
    ''
  ].join('\n'));
  weekly.setProjectsDir(root);
  try {
    const d = (await weekly.report({ used_percentage: 5, resets_at: R / 1000 }, from + 4 * HOUR, '', R, true)).detail;
    assert.equal(d.base, from + 40 * 60e3, 'the first whole hour, not the hour the window opened in');
    assert.equal(weekly.hourBase(from), d.base, 'and it is the one rule recap.js and recappage.js read');
    assert.deepEqual(d.hours.map((h) => [h[0], h[1]]), [[0, 100], [2, 300]],
      'the hour the window opened inside is not the week\'s, and the rest count from the next');
  } finally {
    weekly.setProjectsDir(TMP);
  }
});

// THE TOP SIX BY TOKENS AND THE TOP SIX BY COST, BOTH. This is the list-order fix 1.54.0 shipped:
// the page sorts by whichever unit it shows, and a list cut by one ranking cannot be re-sorted by
// the other. Eight projects whose two orders differ: six that ran many cheap tokens and one that
// ran few dear ones, which is first by cost and seventh by tokens
test('report: the recap\'s lists keep the top six by tokens and the top six by cost', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cuc-both-'));
  const proj = path.join(root, '-work-both');
  fs.mkdirSync(proj, { recursive: true });
  const R = Math.floor(Date.now() / HOUR) * HOUR + 3 * DAY;
  const from = R - 7 * DAY, t = from + HOUR;
  const cheap = [60000, 50000, 40000, 30000, 25000, 20000];      // Haiku input: $1 a million
  cheap.forEach((n, i) => fs.writeFileSync(path.join(proj, 'p' + (i + 1) + '.jsonl'),
    lineIn('/work/p' + (i + 1), 'c' + i, t, 'claude-haiku-4-5', [n, 0, 0, 0]) + '\n'));
  fs.writeFileSync(path.join(proj, 'p7.jsonl'),                    // Opus output: $0.10 for 5,000
    lineIn('/work/p7', 'dear', t, 'claude-opus-5-5', [0, 5000, 0, 0]) + '\n');
  fs.writeFileSync(path.join(proj, 'p8.jsonl'),                    // last by both
    lineIn('/work/p8', 'tail', t, 'claude-haiku-4-5', [1000, 0, 0, 0]) + '\n');
  weekly.setProjectsDir(root);
  try {
    const r = await weekly.report({ used_percentage: 5, resets_at: R / 1000 }, from + 2 * HOUR, '', R, true);
    assert.deepEqual(r.detail.projects.map((e) => e.name), ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'],
      'six by tokens, the dear one by cost, ordered by tokens; the eighth is in neither');
    // ...where the sidebar's sheet, which ranks by cost, cut p6 and put p7 first
    assert.deepEqual(r.projects.map((e) => e.name), ['p7', 'p1', 'p2', 'p3', 'p4', 'p5']);
  } finally {
    weekly.setProjectsDir(TMP);
  }
});

// A RUN IS A TRANSCRIPT THAT RAN IN THE WINDOW. A file is read when it was written to in the last
// eight days, which is wider than a week, so a subagent that ran only before the reset has a file
// in `files` with every hour outside the window. It ran last week, not this one
test('report: a transcript with no hour in the window is not a run of it', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cuc-runs-'));
  const sess = path.join(root, '-work-runs', 'sessR');
  fs.mkdirSync(path.join(sess, 'subagents'), { recursive: true });
  const R = Math.floor(Date.now() / HOUR) * HOUR + 3 * DAY;
  const from = R - 7 * DAY;
  const run = (id, t) => {
    fs.writeFileSync(path.join(sess, 'subagents', 'agent-' + id + '.jsonl'),
      lineIn('/work/runs', 's' + id, t, 'claude-sonnet-5-5', [200, 0, 0, 0]) + '\n');
    fs.writeFileSync(path.join(sess, 'subagents', 'agent-' + id + '.meta.json'), JSON.stringify({ agentType: 'checker' }));
  };
  run('in', from + 2 * HOUR);
  run('before', from - 2 * HOUR);
  weekly.setProjectsDir(root);
  try {
    const d = (await weekly.report({ used_percentage: 5, resets_at: R / 1000 }, from + 3 * HOUR, '', R, true)).detail;
    const ch = d.agents.find((a) => a.key === 'checker');
    assert.equal(ch.tokens, 200, 'the earlier run\'s tokens are not this week\'s');
    assert.equal(ch.runs, 1, 'and neither is the run');
  } finally {
    weekly.setProjectsDir(TMP);
  }
});

test('report covers the weekly window since the reset, not the last seven days', async () => {
  const proj = path.join(TMP, '-work-window');
  fs.mkdirSync(proj, { recursive: true });
  const now = Date.now();
  // the account reset two days ago: a request three days ago belongs to last week
  fs.writeFileSync(path.join(proj, 'w1.jsonl'), [
    JSON.stringify({ type: 'user', timestamp: new Date(now - 3 * DAY).toISOString(), cwd: '/work/window', message: { role: 'user', content: 'window check' } }),
    line('w-old', 'r-old', now - 3 * DAY, 'claude-opus-5-5', [7000, 777, 0, 0]),
    line('w-new', 'r-new', now - HOUR, 'claude-opus-5-5', [40, 4, 0, 0]),
    ''
  ].join('\n'));
  weekly.setProjectsDir(TMP);
  const r = await weekly.report({ used_percentage: 5, resets_at: Math.floor((now + 5 * DAY) / 1000) }, now);
  assert.equal(r.sinceReset, true);
  assert.equal(r.days.length, 3);                                 // reset day, yesterday, today
  const w = r.projects.find((p) => p.name === 'window');
  assert.equal(w.tokens, 44);                                     // last week's request left out
  assert.equal(r.days.reduce((a, d) => a + d.tokens, 0), r.total.input + r.total.output + r.total.cache_creation + r.total.cache_read);
  // no reset known: the last seven days
  const r7 = await weekly.report(null, now);
  assert.equal(r7.sinceReset, false);
  assert.equal(r7.days.length, 7);
  assert.equal(r7.projects.find((p) => p.name === 'window').tokens, 7777 + 44);
});

// A page about a FINISHED window used to run to the newest hour on disk, because the hour filter
// had a bottom and no top. Nothing showed it while the only caller asked about the window it was
// standing in; recap.js asks about the week that just ended and writes the answer down for good, so
// a machine that came back three hours into the new week would have had those three hours spent in
// the old week's permanent record.
test('report: `until` is the ceiling on the hours, and the default is no ceiling at all', async () => {
  // its own projects root, so the only hours in `total` are this fixture's
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cuc-until-'));
  const proj = path.join(root, '-work-until');
  fs.mkdirSync(proj, { recursive: true });
  const now = Date.now();
  // A reset twenty minutes into its hour, three hours ago: so one request sits in an earlier hour,
  // one in the hour the reset itself falls in, and one two hours after it
  const base = now - 3 * HOUR;
  const R = base - (base % HOUR) + 20 * 60 * 1000;
  fs.writeFileSync(path.join(proj, 'u1.jsonl'), [
    line('u-old', 'r-old', R - 3 * HOUR, 'claude-opus-5-5', [1000, 0, 0, 0]),
    line('u-edge', 'r-edge', R - 10 * 60 * 1000, 'claude-opus-5-5', [300, 0, 0, 0]),
    line('u-next', 'r-next', R + 2 * HOUR, 'claude-opus-5-5', [70, 0, 0, 0]),
    ''
  ].join('\n'));
  weekly.setProjectsDir(root);
  const sevenDay = { used_percentage: 61, resets_at: Math.floor(R / 1000) };

  const bounded = await weekly.report(sevenDay, R, 'max_20x', R);
  assert.equal(bounded.total.input, 1300, 'the next week\'s request is not this week\'s');
  // THE HOUR THE RESET FALLS IN BELONGS TO THE OLDER WINDOW, which is the same rule `from` already
  // follows at the other end (`h < from` drops the hour the window opened inside), so no hour is
  // counted in two letters
  assert.equal(bounded.projects[0].tokens, 1300);
  assert.equal(bounded.models[0].tokens, 1300);
  assert.equal(bounded.days.reduce((a, d) => a + d.tokens, 0), 1300);

  // ...and with no ceiling, which is every existing caller, the figure does not move
  const open = await weekly.report(sevenDay, R, 'max_20x');
  assert.equal(open.total.input, 1370);
  assert.equal(open.projects[0].tokens, 1370);
  // a ceiling that is not a number is no ceiling either
  const junk = await weekly.report(sevenDay, R, 'max_20x', null);
  assert.equal(junk.total.input, 1370);
});

// THE BOUNDARY, WHICH THE FIXTURE ABOVE CANNOT SEE. Its reset is twenty minutes into its hour, and
// there `h >= until` and `h > until` agree on every bucket there is: weakening the comparison left
// the whole suite green. A reset ON the hour is what tells the two apart, and it is the commoner of
// the two cases. The rule being pinned is that the hour the reset opens belongs to the NEW window,
// which is the same rule `from` follows at the other end, so no hour is counted in two reports and
// none in zero.
test('report: a reset on the hour puts that hour in the new window, exactly once', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cuc-until-hh-'));
  const proj = path.join(root, '-work-exact');
  fs.mkdirSync(proj, { recursive: true });
  const now = Date.now();
  const R = now - (now % HOUR) - 3 * HOUR;        // a reset exactly on the hour, three hours ago
  fs.writeFileSync(path.join(proj, 'u1.jsonl'), [
    line('u-old', 'r-old', R - 2 * HOUR, 'claude-opus-5-5', [1000, 0, 0, 0]),
    line('u-edge', 'r-edge', R + 10 * 60 * 1000, 'claude-opus-5-5', [500, 0, 0, 0]),
    ''
  ].join('\n'));
  weekly.setProjectsDir(root);

  // the window that ENDED at R
  const older = await weekly.report({ used_percentage: 61, resets_at: Math.floor(R / 1000) }, R, 'max_20x', R);
  assert.equal(older.total.input, 1000, 'the hour the reset opens is not the finished week\'s');

  // ...and the window that STARTS at R, whose own reset is seven days later: it has that hour, so
  // the bucket is in one report rather than in both or in neither
  const newer = await weekly.report(
    { used_percentage: 3, resets_at: Math.floor((R + 7 * DAY) / 1000) }, R + 3 * HOUR, 'max_20x', R + 3 * HOUR);
  assert.equal(newer.total.input, 500);
});

test('reference rate: one account, both PCs over one window, comes out as its plan percent', () => {
  // 2026-11-12: $212.17 + $117.32 over one weekly window on a Max 20x account at 12%
  assert.equal(W.tierKey('default_claude_max_20x'), 'max_20x');
  assert.equal(W.tierKey('default_claude_max_5x'), 'max_5x');
  assert.equal(W.tierKey(null), '');
  assert.ok(Math.abs((212.17 + 117.32) * W.REFERENCE_RATE.max_20x - 12) < 0.05);
  assert.ok(Math.abs(W.REFERENCE_RATE.max_5x / W.REFERENCE_RATE.max_20x - 4) < 1e-9);
});

test('project is named from the cwd, Windows paths included; injected text is no title', async () => {
  const proj = path.join(TMP, 'c--dev-hai');
  fs.mkdirSync(proj, { recursive: true });
  const now = Date.now(), t = now - HOUR;
  fs.writeFileSync(path.join(proj, 'sess2.jsonl'), [
    JSON.stringify({ type: 'user', timestamp: new Date(t).toISOString(), cwd: 'c:\\dev\\hai', message: { role: 'user', content: [{ type: 'text', text: 'Base directory for this skill: c:\\dev\\hai\\.claude\\skills\\onboard' }] } }),
    JSON.stringify({ type: 'user', timestamp: new Date(t).toISOString(), cwd: 'c:\\dev\\hai', message: { role: 'user', content: 'git checkout 개념' } }),
    JSON.stringify({ type: 'assistant', requestId: 'r9', timestamp: new Date(t).toISOString(), cwd: 'c:\\dev\\hai', message: { id: 'm9', model: 'claude-opus-5-5', usage: { input_tokens: 10, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } } }),
    ''
  ].join('\n'));
  weekly.setProjectsDir(proj.replace(/c--dev-hai$/, ''));
  const r = await weekly.report(null, now);
  assert.ok(r.projects.some((e) => e.name === 'hai'));
  assert.ok(r.sessions.some((e) => e.name === 'git checkout 개념'));
});

(async () => {
  let failed = 0;
  for (const t of tests) {
    try { await t.fn(); console.log('PASS ' + t.name); }
    catch (e) { failed++; console.log('FAIL ' + t.name + '\n  ' + (e && e.stack || e)); }
  }
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(failed ? failed + ' of ' + tests.length + ' FAILED' : 'ALL ' + tests.length + ' PASSED');
  process.exit(failed ? 1 : 0);
})();
