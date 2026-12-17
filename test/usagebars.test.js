// The Usage tab's two charts: weekly.js reads the hours (recentHours) and usagebars.js composes
// them. node's assert only. Run: node test/usagebars.test.js
//
// THE ZONE IS PINNED TO SEOUL, nine hours ahead of UTC, so "local" and "UTC" disagree about the hour
// AND about the day for the first nine hours of it. A bucketing that used UTC would put the 03:10
// fixture below on yesterday, and the hour index on 18.
'use strict';
process.env.TZ = 'Asia/Seoul';
const assert = require('assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const weekly = require(path.join(ROOT, 'weekly.js'));
const usagebars = require(path.join(ROOT, 'usagebars.js'));
const recappage = require(path.join(ROOT, 'recappage.js'));
const U = require(path.join(ROOT, 'usage.js'));

const tests = [];
function test(name, fn) { tests.push({ name, fn }); }

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cuc-bars-'));
const PROJ = path.join(TMP, 'projects');
const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;

// "now" is today at 15:20 local, and every fixture is placed in local clock time from it
const NOW = (() => { const d = new Date(); d.setHours(15, 20, 0, 0); return d.getTime(); })();
const at = (daysBack, h, m) => { const d = new Date(NOW); d.setDate(d.getDate() - daysBack); d.setHours(h, m || 0, 0, 0); return d.getTime(); };

let seq = 0;
function line(t, model, v) {
  seq++;
  return JSON.stringify({
    type: 'assistant', requestId: 'r' + seq, timestamp: new Date(t).toISOString(), cwd: '/work/alpha',
    message: { id: 'm' + seq, model, usage: { input_tokens: v[0], output_tokens: v[1], cache_creation_input_tokens: v[2], cache_read_input_tokens: v[3] } }
  });
}

const OPUS = 'claude-opus-5-5', LOCAL = 'qwen3.8:27b';
const FIX = [
  [at(0, 3, 10), OPUS, [1000, 200, 0, 5000]],    // today 03:10 local, which is yesterday in UTC
  [at(0, 3, 40), OPUS, [500, 100, 0, 0]],        // same hour
  [at(0, 14, 50), OPUS, [2000, 400, 300, 0]],
  [at(0, 15, 5), LOCAL, [7000, 900, 0, 0]],      // the hour that is running, a model with no price
  [at(1, 23, 30), OPUS, [100, 10, 0, 0]],        // yesterday, late
  [at(6, 9, 0), OPUS, [300, 30, 0, 0]],          // the first of the seven days
  [at(7, 12, 0), OPUS, [999999, 0, 0, 0]]        // eight days back: not in the chart
];

const sumOf = (list, k) => list.reduce((a, e) => a + e[k], 0);

test('nothing is drawn before the first scan has landed', () => {
  assert.equal(weekly.scannedAt(), 0);
  assert.equal(weekly.recentHours(NOW), null);
  assert.equal(usagebars.compose(null), null);
});

test('24 hourly buckets in LOCAL time, and they add up to the day', async () => {
  fs.mkdirSync(path.join(PROJ, 'alpha'), { recursive: true });
  fs.writeFileSync(path.join(PROJ, 'alpha', 's1.jsonl'), FIX.map((f) => line(f[0], f[1], f[2])).join('\n') + '\n');
  weekly.setProjectsDir(PROJ);
  await weekly.scan(NOW);
  const r = weekly.recentHours(NOW);
  assert.equal(r.hours.length, 24);
  assert.equal(r.hour, 15, 'the running hour is the local one');
  assert.equal(r.hours[3].t, 1200 + 5000 + 600, 'both 03:xx replies are in local hour 3');
  assert.equal(r.hours[14].t, 2700);
  assert.equal(r.hours[15].t, 7900);
  assert.equal(r.hours[15].c, 0, 'a model with no API price is in the tokens and not the dollars');
  assert.ok(r.hours[3].c > 0);
  const today = r.days[6];
  assert.equal(today.day, U.localDayKey(NOW));
  assert.equal(sumOf(r.hours, 't'), today.t, 'the hours add up to the day in tokens');
  assert.ok(Math.abs(sumOf(r.hours, 'c') - today.c) < 1e-12, 'and in dollars');
  // ...and to what the weekly sheet counts for the same day, by the same rules
  const rep = await weekly.report(null, NOW);
  const sheetToday = rep.days.find((d) => d.day === today.day);
  assert.equal(sheetToday.tokens, today.t);
  assert.ok(Math.abs(sheetToday.cost - today.c) < 1e-12);
});

test('seven days, oldest first, today last, and an eighth day back is not one of them', () => {
  const r = weekly.recentHours(NOW);
  assert.equal(r.days.length, 7);
  assert.deepEqual(r.days.map((d) => d.day), [6, 5, 4, 3, 2, 1, 0].map((k) => U.localDayKey(at(k, 12))));
  assert.equal(r.days[5].t, 110, 'yesterday 23:30');
  assert.equal(r.days[0].t, 330, 'the first day');
  assert.equal(sumOf(r.days, 't'), 110 + 330 + r.days[6].t, 'the 999,999 of eight days back is nowhere');
});

test('both units are composed, with heights, figures and a sentence for each chart', () => {
  const raw = weekly.recentHours(NOW);
  const b = usagebars.compose(raw);
  assert.equal(b.hour, 15);
  assert.equal(b.today, 6);
  assert.deepEqual(b.axis, ['00:00', '06:00', '12:00', '18:00']);
  assert.equal(b.days.length, 7);
  for (const k of ['tok', 'usd']) {
    assert.equal(b[k].hours.bars.length, 24, k + ' hours');
    assert.equal(b[k].week.bars.length, 7, k + ' days');
    for (const x of b[k].hours.bars.concat(b[k].week.bars)) assert.ok(x.h >= 0 && x.h <= 100 && typeof x.t === 'string');
    assert.equal(Math.max(...b[k].hours.bars.map((x) => x.h)), 100, k + ': the busiest hour is full height');
    assert.ok(/^Today by hour: /.test(b[k].hours.aria) && /^Last 7 days: /.test(b[k].week.aria));
  }
  // the header's totals are the sums of what is drawn, in the recap's formats
  assert.equal(b.tok.hours.total, recappage.fmtBig(sumOf(raw.hours, 't')));
  assert.equal(b.usd.hours.total, recappage.dollars(sumOf(raw.hours, 'c')));
  assert.equal(b.tok.week.total, recappage.fmtBig(sumOf(raw.days, 't')));
  // the units really differ: in tokens hour 15 is the busiest, in dollars it is nothing at all
  assert.equal(b.tok.hours.bars[15].h, 100);
  assert.equal(b.usd.hours.bars[15].h, 0);
  assert.match(b.usd.hours.bars[15].t.split('\n')[0], /^15:00 · \$0$/, 'ran, but on a model with no price');
  assert.equal(b.tok.hours.bars[2].t, '02:00 · no activity', 'an empty hour has no model rows');
  // a day bar carries its own figure, and an empty day carries none
  // NO FIGURE IS PRINTED ON A DAY BAR (1.56.1): the day's value is in its title, in the chart's
  // sentence and on the hover card instead, so it is still there without a pointer
  assert.ok(!('v' in b.tok.week.bars[6]));
  assert.equal(b.tok.week.bars[6].s, recappage.fmtBig(raw.days[6].t));
  assert.ok(b.tok.week.bars[6].t.split('\n')[0].endsWith(recappage.fmtBig(raw.days[6].t) + ' tokens'));
  assert.ok(b.tok.week.aria.indexOf(b.days[6] + ' ' + recappage.fmtBig(raw.days[6].t)) >= 0);
  assert.match(b.tok.week.bars[2].t, /no activity$/);
  const big = usagebars.compose({ hour: 0, minute: 0, hours: raw.hours, days: raw.days.map((d, i) => Object.assign({}, d, { c: i === 6 ? 1052.56 : d.c })) });
  assert.equal(big.usd.week.bars[6].s, '$1,053', 'the card heading keeps the whole figure');
  assert.match(big.usd.week.bars[6].t.split('\n')[0], /\$1,053 at API prices$/, 'the hover keeps the whole figure');
  // a small entry is still a mark
  assert.ok(b.tok.week.bars[5].h >= usagebars.MIN_H);
});

// THE HOVER CARD'S ROWS (1.56.1): per model, under the Weekly Details' names, adding up to the slot
test('each slot is split by model, the split adds up, and an empty model is left out', () => {
  const raw = weekly.recentHours(NOW);
  for (const e of raw.hours.concat(raw.days)) {
    const ms = Object.values(e.m);
    assert.equal(ms.reduce((a, r) => a + r.t, 0), e.t, 'tokens by model add up to the slot');
    assert.ok(Math.abs(ms.reduce((a, r) => a + r.c, 0) - e.c) < 1e-12, 'and dollars');
  }
  assert.deepEqual(Object.keys(raw.hours[3].m), ['Opus 5.5'], 'hour 3 ran only Opus, under its sheet name');
  assert.deepEqual(Object.keys(raw.hours[15].m), ['qwen3.8:27b']);
  assert.equal(raw.days[6].m['Opus 5.5'].t + raw.days[6].m['qwen3.8:27b'].t, raw.days[6].t);
  const b = usagebars.compose(raw);
  // today has both models; an hour with one model has one row, an empty hour none
  assert.deepEqual(b.tok.week.bars[6].r.map((r) => r.n), ['Opus 5.5', 'qwen3.8:27b'], 'biggest first (9,500 against 7,900)');
  assert.deepEqual(b.tok.hours.bars[14].r, [{ n: 'Opus 5.5', v: recappage.fmtBig(2700) + ' tokens' }]);
  assert.deepEqual(b.tok.hours.bars[2].r, []);
  // in dollars the local model follows the recap: `local`, at the bottom
  assert.deepEqual(b.usd.week.bars[6].r.map((r) => r.n + '=' + r.v), ['Opus 5.5=' + recappage.dollars(raw.days[6].m['Opus 5.5'].c), 'qwen3.8:27b=local']);
  assert.deepEqual(b.usd.hours.bars[15].r, [{ n: 'qwen3.8:27b', v: 'local' }]);
  // the heading and the rows are also in the title, so none of it is hover-only
  assert.equal(b.tok.hours.bars[14].k, '14:00');
  assert.equal(b.tok.week.bars[6].k, b.days[6]);
  assert.equal(b.tok.hours.bars[14].t, '14:00 · 3k tokens\nOpus 5.5  3k tokens');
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
