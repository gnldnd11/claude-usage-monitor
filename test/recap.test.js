// The letter a finished week leaves behind: when one is written, and the six ways it is refused.
// node's assert only. Run: node test/recap.test.js
//
// Nothing under ~/.claude is read: weekly.js is pointed at an empty temp directory, so every letter
// here has a real (zero) aggregation and a real curve. The curve is what this suite is about.
'use strict';
const assert = require('assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const recap = require(path.join(ROOT, 'recap.js'));
const forecast = require(path.join(ROOT, 'forecast.js'));
const weekly = require(path.join(ROOT, 'weekly.js'));
const R = recap._internal;
const F = forecast._internal;

const tests = [];
function test(name, fn) { tests.push({ name, fn }); }

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

// A fixed origin, so an assertion names a moment rather than whenever it ran (forecast.test.js uses
// the same one). It is a Friday in 2027; nothing here reads the real clock
const T0 = 1800000000000;
const resetS = (ms) => Math.floor(ms / 1000);
const TIER = 'max_20x';

// An empty projects directory: report() then answers with real zeroes rather than this machine's
// own week, and the suite does not depend on what is in anybody's home folder
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cuc-recap-'));
weekly.setProjectsDir(TMP);
weekly.init(null);

// The two stores, as closures over one box the test can read. JSON round-tripped on the way in,
// which is what a globalState memento does, so nothing here can pass a live object reference
// between the module and the assertion
function fresh(pre) {
  const box = { letters: (pre && pre.letters) || [], seen: (pre && pre.seen) || null, log: [] };
  forecast.init(null);
  F.reset();
  R.reset();
  recap.init({
    letters: { load: () => box.letters, save: (v) => { box.letters = JSON.parse(JSON.stringify(v)); } },
    seen: { load: () => box.seen, save: (v) => { box.seen = JSON.parse(JSON.stringify(v)); } },
    log: (m) => box.log.push(m)
  });
  return box;
}

function wk(pct, resetMs) { return { seven_day: { used_percentage: pct, resets_at: resetS(resetMs) } }; }

// One assistant turn of a transcript, in the shape weekly.js parses. Only one test needs real
// hours; the rest want the empty directory above, where the aggregation is a real zero
function jline(req, t, input) {
  return JSON.stringify({
    type: 'assistant', requestId: req, timestamp: new Date(t).toISOString(), cwd: '/work/letter',
    message: {
      id: 'm-' + req, model: 'claude-opus-5-5',
      usage: { input_tokens: input, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }
    }
  });
}

// ONE READING, IN THE ORDER extension.js TAKES IT. Every test goes through this rather than calling
// the two modules itself, because the order is the thing under test
async function reading(pct, resetMs, t) {
  const u = wk(pct, resetMs);
  const wrote = await recap.observe(u, t, TIER);
  forecast.observe(u, t);
  return wrote;
}

// A week's worth of rises in forecast.js's series and nothing else: this is the state a PC has when
// it has been watching a window without rolling it yet, and the state a restart restores
function curveFor(resetMs, pts, startPct, startAt, step) {
  for (let i = 0; i < pts; i++) forecast.observe(wk(startPct + i, resetMs), startAt + i * step);
}

// ---------------------------------------------------------------------------------------------
// 1. the letter
// ---------------------------------------------------------------------------------------------
test('the first reading this PC ever takes writes no letter, only the mark', async () => {
  const box = fresh();
  const A = T0;
  assert.equal(await reading(40, A, A - 6 * HOUR), false);
  assert.deepEqual(box.letters, [], 'a week this PC watched none of is not a week');
  assert.deepEqual(box.seen, { reset: A, p: 40, at: A - 6 * HOUR }, 'the mark is stored, and survives a restart');
});

test('a weekly reset writes one letter, and its curve is not empty', async () => {
  const box = fresh();
  const A = T0, B = T0 + 7 * DAY;
  // six hours of readings inside the window that is about to end
  for (let i = 0; i <= 6; i++) await reading(40 + i, A, A - 6 * HOUR + i * HOUR);
  assert.deepEqual(box.letters, [], 'nothing is written while the window runs');

  // the reset: a new reset moment, and the percentage back near zero
  assert.equal(await reading(2, B, A + MIN), true);
  assert.equal(box.letters.length, 1);
  const l = box.letters[0];

  // THE CURVE IS THE WHOLE POINT. One pair per whole point, oldest first, in the shape the design
  // fixed: [[p, at], ...] rather than objects
  assert.ok(l.curve.length > 0, 'an empty curve is a letter with no hero in it');
  assert.equal(l.curve.length, 7, 'seven readings, each a point higher than the last');
  assert.deepEqual(l.curve[0], [40, A - 6 * HOUR]);
  assert.deepEqual(l.curve[6], [46, A]);
  assert.deepEqual(l.end, { p: 46, at: A }, 'the right end of the curve is the last real reading');

  // the window it is about, and the fields a reader is promised
  assert.equal(l.v, R.V);
  assert.equal(l.id, A, 'the id is the finished window\'s own reset moment');
  assert.equal(l.to, A);
  assert.equal(l.from, A - 7 * DAY);
  assert.equal(l.takenAt, A + MIN);
  assert.equal(l.read, false);
  assert.equal(l.tier, TIER);
  assert.deepEqual(l.tokens, { input: 0, output: 0, cache_creation: 0, cache_read: 0 }, 'an empty projects dir');
  assert.equal(l.req, 0);
  assert.equal(l.cost, 0);
  assert.deepEqual(l.projects, []);
  assert.deepEqual(l.models, []);
  assert.equal(l.days.length, 8, 'a window that opens mid-morning spans eight calendar days');
  for (const d of l.days) assert.deepEqual(Object.keys(d), ['d', 't', 'm'], 'sub is t - m, so it is not stored');
  assert.deepEqual(l.cover, { pts: 7, firstAt: A - 6 * HOUR, lastAt: A, days: 8 },
    'written at the reset, so every day of it is still backed by transcripts');
  // and the mark now describes the NEW window, so the same roll cannot be seen twice
  assert.deepEqual(box.seen, { reset: B, p: 2, at: A + MIN });
});

test('a reset seen after a restart still writes the letter: the mark came off disk', async () => {
  // the mark is all that is left of the old window in memory, and forecast.js's series is restored
  // from its own key: this is the PC that was shut when the week rolled
  const A = T0, B = T0 + 7 * DAY;
  const box = fresh({ seen: { reset: A, p: 61, at: A - 2 * HOUR } });
  curveFor(A, 5, 57, A - 10 * HOUR, HOUR);
  assert.equal(await reading(3, B, A + 3 * HOUR), true);
  assert.equal(box.letters.length, 1);
  const l = box.letters[0];
  assert.equal(l.curve.length, 5);
  // the mark is two hours newer than the last rise, so IT is the right end
  assert.deepEqual(l.end, { p: 61, at: A - 2 * HOUR });
  assert.equal(l.cover.lastAt, A - 2 * HOUR);
});

test('a mark older than the last rise still cannot pin the end behind the curve', async () => {
  // A CONSTRUCTED STATE, and deliberately so. The mark and forecast.js's rows are written on the
  // same event (a change in the rounded percentage), so the stored mark should never be older than
  // the newest row; this is the invariant that holds if one of the two writes is ever lost, or if a
  // future reader of forecastV1 writes rows this file did not see. A tail that goes backwards is
  // not drawable, so the one line in `build` that prevents it gets a test of its own
  const A = T0, B = T0 + 7 * DAY;
  const box = fresh({ seen: { reset: A, p: 50, at: A - 9 * HOUR } });
  curveFor(A, 4, 50, A - 9 * HOUR, 2 * HOUR);     // the last rise is three hours before the reset
  assert.equal(await reading(1, B, A + MIN), true);
  const l = box.letters[0];
  assert.deepEqual(l.end, { p: 53, at: A - 3 * HOUR }, 'the newer of the two real readings');
  assert.ok(l.end.at >= l.curve[l.curve.length - 1][1], 'a tail that goes backwards is not drawable');
});

// ---------------------------------------------------------------------------------------------
// 1b. the hours the letter is allowed to count
// ---------------------------------------------------------------------------------------------
test('a letter counts the hours of ITS week, not every hour since', async () => {
  // THE ONLY TEST IN THIS FILE WITH A TRANSCRIPT IN IT, and that is why it exists. Everywhere else
  // weekly.js is pointed at an empty directory, where an aggregation of the right span and an
  // aggregation of the wrong one are both zero: dropping report()'s fourth argument (`until`), which
  // this call is the only reason weekly.js has, left the whole suite green. The hours it bounds are
  // hours of the NEXT week, and they would land in the old week's permanent record
  const A = T0, B = T0 + 7 * DAY;
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cuc-recap-hours-'));
  const proj = path.join(root, '-work-letter');
  fs.mkdirSync(proj, { recursive: true });
  const f = path.join(proj, 'u1.jsonl');
  fs.writeFileSync(f, [
    jline('r-in', A - 3 * HOUR, 1000),        // inside the week the letter is about
    jline('r-after', A + 2 * HOUR, 70),       // two hours into the week that replaced it
    ''
  ].join('\n'));
  // weekly.js lists files by mtime against `now - KEEP_MS`, and `now` here is a fixed 2027 moment
  fs.utimesSync(f, A / 1000, A / 1000);
  weekly.setProjectsDir(root);
  try {
    const box = fresh({ seen: { reset: A, p: 61, at: A - HOUR } });
    curveFor(A, 6, 56, A - 12 * HOUR, 2 * HOUR);
    assert.equal(await reading(2, B, A + MIN), true);
    const l = box.letters[0];
    assert.equal(l.tokens.input, 1000, 'the new week\'s hours are not in the old week\'s letter');
    assert.equal(l.req, 1);
    // and the same ceiling reaches the rankings and the day rows, which are read off the same loop
    assert.equal(l.projects.length, 1);
    assert.equal(l.projects[0].t, 1000);
    assert.equal(l.models[0].t, 1000);
    assert.equal(l.days.reduce((a, d) => a + d.t, 0), 1000);
  } finally {
    weekly.setProjectsDir(TMP);          // every test after this one is back on the empty directory
  }
});

// ---------------------------------------------------------------------------------------------
// 2. the refusals
// ---------------------------------------------------------------------------------------------
test('a letter already in the record is not written again, drift included', async () => {
  const A = T0, B = T0 + 7 * DAY;
  // another VS Code window saw the same reset first and wrote it. Its id is a second off, because
  // two readings of one reset moment can differ by that much.
  //
  // `from` AND `to` ARE ON IT BECAUSE saneLetters NOW ASKS FOR THEM, and the omission mattered: a
  // row the record will not keep is a row held() cannot see, so a skeleton with an id and nothing
  // else no longer stands in for the other window's letter here
  const other = { id: A + 1000, v: 1, from: A + 1000 - 7 * DAY, to: A + 1000 };
  const box = fresh({ seen: { reset: A, p: 61, at: A - HOUR }, letters: [other] });
  curveFor(A, 6, 56, A - 12 * HOUR, 2 * HOUR);
  assert.equal(await reading(2, B, A + MIN), false);
  assert.equal(box.letters.length, 1, 'still the other window\'s letter and nothing else');
  assert.equal(box.letters[0].id, A + 1000);
});

test('a letter that lands during the aggregation is still not written twice', async () => {
  // the dedupe that matters is the one AFTER the await: the scan takes seconds and the other window
  // is doing the same work at the same moment
  const A = T0, B = T0 + 7 * DAY;
  const box = fresh({ seen: { reset: A, p: 61, at: A - HOUR } });
  curveFor(A, 6, 56, A - 12 * HOUR, 2 * HOUR);
  const pending = recap.observe(wk(2, B), A + MIN, TIER);
  // the other window gets there first, with a letter the record will keep (saneLetters)
  box.letters = [{ id: A, v: 1, from: A - 7 * DAY, to: A, curve: [[1, A]] }];
  assert.equal(await pending, false);
  assert.equal(box.letters.length, 1);
  assert.deepEqual(box.letters[0].curve, [[1, A]], 'the stored letter is untouched');
});

test('a window that ended more than eight days ago is not written at all', async () => {
  const A = T0, B = T0 + 7 * DAY;
  const box = fresh({ seen: { reset: A, p: 61, at: A - HOUR } });
  curveFor(A, 6, 56, A - 12 * HOUR, 2 * HOUR);
  assert.equal(weekly.KEEP_MS, 8 * DAY, 'the refusal is weekly.js\'s own reach, not a copy of it');
  // one day inside the reach: written
  assert.equal(await reading(2, B, A + 7 * DAY), true);
  assert.equal(box.letters.length, 1);

  const box2 = fresh({ seen: { reset: A, p: 61, at: A - HOUR } });
  curveFor(A, 6, 56, A - 12 * HOUR, 2 * HOUR);
  assert.equal(await reading(2, B, A + 8 * DAY + MIN), false, 'the hours it was made of are pruned');
  assert.deepEqual(box2.letters, []);
  assert.ok(box2.log.join('\n').indexOf('past the transcripts') >= 0, box2.log.join('\n'));
});

test('a five-hour window rolling writes nothing: only the week sends letters', async () => {
  const box = fresh();
  const A = T0, W = T0 + 3 * DAY;
  // the week stands still while the five-hour window rolls four times
  for (let i = 0; i < 4; i++) {
    const u = {
      five_hour: { used_percentage: 10 * i, resets_at: resetS(A + i * 5 * HOUR) },
      seven_day: { used_percentage: 40 + i, resets_at: resetS(W) }
    };
    assert.equal(await recap.observe(u, A + i * HOUR, TIER), false);
    forecast.observe(u, A + i * HOUR);
  }
  assert.deepEqual(box.letters, []);
  assert.equal(box.seen.reset, W, 'the mark is the week\'s, and the five-hour window is not read');
});

test('an account with no five-hour limit is no different, and a reading with neither says nothing', async () => {
  const box = fresh();
  assert.equal(await recap.observe({ five_hour: null, seven_day: null }, T0, TIER), false);
  assert.equal(await recap.observe(null, T0, TIER), false);
  assert.equal(await recap.observe({ seven_day: { used_percentage: null, resets_at: resetS(T0) } }, T0, TIER), false);
  assert.equal(await recap.observe({ seven_day: { used_percentage: 5, resets_at: 0 } }, T0, TIER), false);
  assert.equal(box.seen, null, 'nothing above was a reading of the week');
  // and the ordinary no-session shape (an authenticated Ultra, 2026-10-30) marks as usual
  assert.equal(await recap.observe({ five_hour: null, seven_day: { used_percentage: 5, resets_at: resetS(T0) } }, T0, TIER), false);
  assert.deepEqual(box.seen, { reset: T0, p: 5, at: T0 });
});

test('a reading that arrives behind the mark is dropped, and does not read as a roll', async () => {
  const A = T0, B = T0 + 7 * DAY;
  const box = fresh({ seen: { reset: B, p: 10, at: B + HOUR } });
  curveFor(A, 6, 56, A - 12 * HOUR, 2 * HOUR);
  // a stale answer about the PREVIOUS window, arriving after the new one was already seen
  assert.equal(await reading(61, A, B), false, 'an old answer is not a new week');
  assert.deepEqual(box.letters, []);
  assert.deepEqual(box.seen, { reset: B, p: 10, at: B + HOUR }, 'the mark did not move backwards');
});

test('a reset moment in the future did not end a window', async () => {
  // a limit being reconfigured, not a week finishing: the new reset is not the old one and the old
  // one has not arrived
  const A = T0 + 2 * DAY;
  const box = fresh({ seen: { reset: A, p: 61, at: T0 } });
  curveFor(A, 6, 56, T0 - 12 * HOUR, 2 * HOUR);
  assert.equal(await reading(61, T0 + 9 * DAY, T0 + MIN), false);
  assert.deepEqual(box.letters, []);
  assert.equal(box.seen.reset, T0 + 9 * DAY, 'the newest reading is still the truth about now');
});

// ---------------------------------------------------------------------------------------------
// 3. the order, which is the one fault that cannot be seen from inside either module
// ---------------------------------------------------------------------------------------------
test('forecast.observe() first and the curve is gone: no letter, and the log says why', async () => {
  // THIS IS THE HAZARD, held down so the behaviour is on the record: forecast.js throws the series
  // away the moment it sees a new reset, so a snapshot taken after it has nothing to copy. The
  // guard against it in the product is test/host.test.js, which drives the real call site
  const A = T0, B = T0 + 7 * DAY;
  const box = fresh({ seen: { reset: A, p: 61, at: A - HOUR } });
  curveFor(A, 6, 56, A - 12 * HOUR, 2 * HOUR);
  assert.equal(forecast.curve('seven_day', A).length, 6, 'the curve is there to begin with');
  forecast.observe(wk(2, B), A + MIN);                              // the wrong order
  assert.equal(forecast.curve('seven_day', A), null, 'and now it does not exist anywhere');
  assert.equal(await recap.observe(wk(2, B), A + MIN, TIER), false);
  assert.deepEqual(box.letters, [], 'a letter with an empty hero is worse than no letter');
  assert.ok(box.log.join('\n').indexOf('no curve left to copy') >= 0, box.log.join('\n'));
});

test('the copy happens in the caller\'s own tick, not merely before the next await', async () => {
  // THE PRODUCTION TICK, REPRODUCED RATHER THAN DESCRIBED. extension.js cannot await
  // recap.observe (processTapped is synchronous), so forecast.observe runs on the very next line of
  // the same tick. The helper above awaits the call before taking that line, which holds the ORDER
  // of the two statements down but not the SYNCHRONY of the copy: an `await` inserted inside
  // recap.observe anywhere above the copy passed this whole suite, and the letter it produced had
  // nothing in it. Here the first call is left pending on purpose
  const A = T0, B = T0 + 7 * DAY;
  const box = fresh({ seen: { reset: A, p: 61, at: A - HOUR } });
  curveFor(A, 6, 56, A - 12 * HOUR, 2 * HOUR);
  const pending = recap.observe(wk(2, B), A + MIN, TIER);   // not awaited: the caller cannot
  forecast.observe(wk(2, B), A + MIN);                      // the very next line, same tick
  assert.equal(forecast.curve('seven_day', A), null, 'the hazard is live, so this is not vacuous');
  assert.equal(await pending, true, 'the curve was read after the series had been thrown away');
  assert.equal(box.letters.length, 1);
  assert.equal(box.letters[0].curve.length, 6, 'and it is the whole curve, not a tail of it');
  assert.deepEqual(box.letters[0].curve[0], [56, A - 12 * HOUR]);
  assert.deepEqual(box.letters[0].curve[5], [61, A - 2 * HOUR]);
});

// ---------------------------------------------------------------------------------------------
// 4. eight letters
// ---------------------------------------------------------------------------------------------
test('the ninth letter pushes the oldest out and eight are kept', async () => {
  const A = T0, B = T0 + 7 * DAY;
  const old = [];
  // every one of them dateable, which is what the record keeps (saneLetters)
  for (let i = 0; i < 8; i++) {
    const to = A - (8 - i) * 7 * DAY;
    old.push({ id: to, v: 1, from: to - 7 * DAY, to });
  }
  const box = fresh({ seen: { reset: A, p: 61, at: A - HOUR }, letters: old });
  curveFor(A, 6, 56, A - 12 * HOUR, 2 * HOUR);
  assert.equal(await reading(2, B, A + MIN), true);
  assert.equal(box.letters.length, R.MAX_LETTERS);
  assert.equal(box.letters.length, 8);
  assert.equal(box.letters[7].id, A, 'the new one is last: the design\'s order is newest at the end');
  assert.equal(box.letters[0].id, A - 7 * 7 * DAY, 'and the oldest of the nine is gone');
});

test('a hand-edited record cannot make this write a letter a poll', async () => {
  // globalState is editable and another version of this extension can have written it, so the
  // record is rebuilt rather than trusted. An entry with no usable id is the one that matters: it
  // would match no week, so every reset would look new
  assert.deepEqual(R.saneLetters(null), []);
  assert.deepEqual(R.saneLetters('letters'), []);
  const dated = (id) => ({ id, from: id - 7 * DAY, to: id });
  assert.deepEqual(R.saneLetters([null, 7, 'x', { id: 'nope' }, { id: NaN }, { id: null }, { id: '1800000000000' }]), []);
  assert.deepEqual(R.saneLetters([dated(5)]), [dated(5)]);
  assert.equal(R.saneLetters(Array.from({ length: 20 }, (_, i) => dated(i))).length, R.MAX_LETTERS);
  // THE TWO FIELDS THE WEEK IS NAMED BY GO THROUGH THE SAME DOOR, and they are here because the
  // page reads them UNCONDITIONALLY: label() and span() are `new Date(Number(ms))`, so a `from` of
  // null used to print as "Week of Jan 1" in the tab, "JAN 1 - JAN 1" at the head of the sheet and
  // "Jan 1" in the row of other weeks. heroOf asked Number.isFinite of the same field and refused
  // to draw, so one field was being read by two standards in one file.
  //
  // Every value Number() turns INTO a number is in this list, which is the only spelling that can
  // tell the two guards apart (the lesson heroPoints's fixture was rewritten for)
  for (const bad of [null, '', true, [], '1800000000000', NaN, undefined]) {
    const tag = ' = ' + JSON.stringify(bad);
    assert.deepEqual(R.saneLetters([{ id: 5, from: bad, to: 2 }]), [], 'from' + tag);
    assert.deepEqual(R.saneLetters([{ id: 5, from: 1, to: bad }]), [], 'to' + tag);
  }
  assert.deepEqual(R.saneLetters([{ id: 5 }]), [], 'a letter with no span is a week nothing can name');
  // AND A MOMENT Date CANNOT TAKE IS NOT A MOMENT HERE EITHER, which is the half of saneSeen's rule
  // this door was missing until 2026-12-07. 1e20 is finite, so it came through and label() drew it:
  // `new Date(1e20).getMonth()` is NaN rather than a throw, so the tab read "Week of undefined NaN"
  // and the head of the sheet "UNDEFINED NAN - JAN 15". Same value, same hand-edited store as the
  // mark's own 1e20 below
  for (const far of [1e20, -1e20, R.MAX_TIME + 1, Infinity, -Infinity]) {
    const tag = ' = ' + far;
    assert.deepEqual(R.saneLetters([{ id: 5, from: far, to: 7 * DAY }]), [], 'from' + tag);
    assert.deepEqual(R.saneLetters([{ id: 5, from: 1, to: far }]), [], 'to' + tag);
    assert.deepEqual(R.saneLetters([{ id: far, from: 1, to: 2 }]), [], 'id' + tag);
  }
  assert.deepEqual(R.saneLetters([{ id: R.MAX_TIME, from: 1, to: R.MAX_TIME }]),
    [{ id: R.MAX_TIME, from: 1, to: R.MAX_TIME }], 'and the edge of the range is inside it');
  // ...AND THE WEEK HAS TO RUN FORWARDS. heroOf asks `to > from` of the same two fields before it
  // will draw, so the door asks all three of its questions rather than two of them: span() prints
  // both ends unconditionally, and a range at the head of the sheet that ends before it starts is
  // a fabricated week rather than a sentence that can be left out
  assert.equal(R.span(W2, W1), 'JAN 22 - JAN 15', 'what a reversed letter would have printed');
  assert.deepEqual(R.saneLetters([{ id: W1, from: W2, to: W1 }]), [], 'a week that ends first');
  assert.deepEqual(R.saneLetters([{ id: 5, from: 5, to: 5 }]), [], 'and one of no width');
  assert.equal(R.saneSeen(null), null);
  assert.equal(R.saneSeen({ reset: 'x', p: 1, at: 2 }), null);
  assert.equal(R.saneSeen({ reset: 1, p: 1 }), null);
  assert.deepEqual(R.saneSeen({ reset: 1, p: 2, at: 3, junk: 4 }), { reset: 1, p: 2, at: 3 });
  // A MOMENT Date CANNOT TAKE IS NOT A MOMENT, and this is the one bad value in either store that
  // broke something other than this feature. `{ reset: 1e20 }` is finite, so it used to pass, and
  // then `new Date(reset).toISOString()` on the first line of the snapshot threw RangeError, out
  // of a call that stands BEFORE forecast.observe, saveUsage and the panel's own push, so the tap
  // stopped refreshing the panel, and the bad mark stayed on disk to do it again at every poll
  assert.equal(R.saneSeen({ reset: 1e20, p: 5, at: 3 }), null);
  assert.equal(R.saneSeen({ reset: 1, p: 5, at: -1e20 }), null);
  assert.equal(R.saneSeen({ reset: Infinity, p: 5, at: 3 }), null);
  assert.deepEqual(R.saneSeen({ reset: 8.64e15, p: 5, at: 3 }), { reset: 8.64e15, p: 5, at: 3 },
    'and the edge of the range is inside it: 8.64e15 is a date, 8.64e15 + 1 is not');
  assert.equal(R.saneSeen({ reset: 8.64e15 + 1, p: 5, at: 3 }), null);
  // and the coercions the global isFinite let through: Number(null) is 0, so a null reset read as a
  // mark about 1970 and was refused a letter four steps later by the KEEP_MS check, by accident
  assert.equal(R.saneSeen({ reset: null, p: null, at: null }), null);
  assert.equal(R.saneSeen({ reset: '1800000000000', p: 2, at: 3 }), null);
  // THE BELT IS LONGER THAN THE TROUSERS. MAX_CURVE is unreachable while forecast.js's own cap is
  // the same number, which is a reason to assert the relation rather than to drop the slice: a
  // comment cannot notice the day one of the two moves
  assert.ok(R.MAX_CURVE >= F.MAX_ROWS,
    'MAX_CURVE ' + R.MAX_CURVE + ' is below forecast.js MAX_ROWS ' + F.MAX_ROWS);
  // AND THE BELT UNDER THE LOG LINES, which the two doors make unreachable and which is the whole of
  // finish()'s "never rejects": its catch formats a moment, so a second throw inside the handler for
  // the first is an unhandled rejection in the extension host. Unreachable and load-bearing is the
  // same shape of thing as MAX_CURVE, and gets the same treatment
  assert.equal(R.stamp(0), '1970-01-01T00:00:00.000Z');
  assert.equal(R.stamp(R.MAX_TIME + 1), '8640000000000001', 'past the range: a string, not a throw');
  assert.equal(R.stamp(1e20), '100000000000000000000');
  assert.equal(R.stamp(NaN), 'NaN');
  assert.equal(R.stamp(undefined), 'undefined');
});

test('a reading whose percentage is not a figure is not a reading of the week', async () => {
  // THE SAME COERCION, ON THE WIRE. readingOf asked `used_percentage != null` and then
  // Math.round(Number(...)), so a body answering an empty string arrived as a reading of NOUGHT: it
  // became the mark's `p`, then the letter's `end.p`, and then the head sentence "The week ended at
  // 0%." in a record that is written once and can never be corrected. headline() guards its own
  // field and that is not enough on its own, because the same nought reaches the curve through
  // forecast.js and build() takes the LATER of the mark and the curve's tail.
  //
  // extension.js's pctOf now refuses this a step earlier, which is what keeps the live meters from
  // drawing it too, so this door is the belt -- and a belt with no assertion is the thing this file
  // asserts MAX_CURVE and stamp() for. '61' is in the list because the wire hands this module
  // numbers (pctOf converts a numeral in quotes before usageCache is built), so a string here is
  // somebody else's value by the time it arrives
  const A = T0, B = T0 + 7 * DAY;
  for (const bad of ['', true, [], null, undefined, NaN, '61']) {
    const tag = ' = ' + JSON.stringify(bad);
    const box = fresh({ seen: { reset: A, p: 61, at: A - HOUR } });
    curveFor(A, 6, 56, A - 12 * HOUR, 2 * HOUR);
    const u = { seven_day: { used_percentage: bad, resets_at: resetS(B) } };
    assert.equal(await recap.observe(u, A + MIN, TIER), false, 'no letter' + tag);
    assert.deepEqual(box.seen, { reset: A, p: 61, at: A - HOUR }, 'and the mark did not move' + tag);
    assert.deepEqual(box.letters, [], 'nor was a week written at nought' + tag);
  }
  // ...and the reading either side of that is the roll it was always meant to be
  const box = fresh({ seen: { reset: A, p: 61, at: A - HOUR } });
  curveFor(A, 6, 56, A - 12 * HOUR, 2 * HOUR);
  assert.equal(await reading(2, B, A + MIN), true, 'a figure is still a reading');
  assert.equal(box.letters.length, 1);
});

test('a mark no Date can take is dropped, and the next reading replaces it', async () => {
  // THE SAME FAULT AS A BEHAVIOUR, because the unit assertions above would still pass if the throw
  // moved somewhere else. Nothing here throws, which is the whole assertion: the old code threw
  // synchronously out of recap.observe and the caller's remaining lines never ran
  const box = fresh({ seen: { reset: 1e20, p: 5, at: T0 } });
  assert.equal(await reading(6, T0, T0 + MIN), false, 'with no mark, this is a first reading');
  assert.deepEqual(box.seen, { reset: T0, p: 6, at: T0 + MIN }, 'and the bad mark is off the disk');
  assert.deepEqual(box.letters, [], 'the price of the repair is one week\'s letter');
});

// ---------------------------------------------------------------------------------------------
// 5. what it costs to store
// ---------------------------------------------------------------------------------------------
test('a full-length letter is a few KB, so eight of them are a per-cent of the state row', async () => {
  // The curve cannot be longer than forecast.js's series (one row per whole point, 101 of them at
  // the very most, capped at 128), so this is the worst letter that can exist
  const A = T0, B = T0 + 7 * DAY;
  const box = fresh({ seen: { reset: A, p: 100, at: A } });
  curveFor(A, 101, 0, A - 100 * HOUR, HOUR);
  assert.equal(await reading(1, B, A + MIN), true);
  const l = box.letters[0];
  assert.equal(l.curve.length, 101);
  assert.ok(l.curve.length <= R.MAX_CURVE, 'and the cap is above that: ' + R.MAX_CURVE);
  const bytes = JSON.stringify(l).length;
  // THE ROW THIS IS A FRACTION OF MOVES, so the bound is written under every measurement of it
  // rather than at one. The same state row (globalState, saegim.claude-usage-crab) measured 555,843
  // bytes on 2026-12-06 and 500,461 on 2026-12-07, which puts these eight letters at 3.62% and at
  // 4.02% of it; recap.js's header carries both figures and says so. 536KB stood here, which is
  // forecast.js's own measurement of the same row and not the one recap.js quotes. Eight letters
  // have to stay a rounding error on the smaller of them, or the once-a-week write stops being free
  assert.ok(bytes < 4096, 'one letter is ' + bytes + ' bytes');
  assert.ok(bytes * R.MAX_LETTERS < 0.1 * 500 * 1024, 'eight letters are ' + (bytes * 8) + ' bytes');
});

// ---------------------------------------------------------------------------------------------
// 6. the reading side
// ---------------------------------------------------------------------------------------------
// There was no reader when the writing above was built, on purpose (recap.js says why). This is
// what the page asks for, and every assertion here is about one of two things: that the sentences
// are made HERE and not on the page, and that what is handed out is a copy.

// A letter as the store holds one, short of the fields only the page's drawing reads. `id` is the
// reset moment, which is what every door below takes
function row(from, endP, read, firstAt) {
  const to = from + 7 * DAY;
  return {
    v: 1, id: to, from, to, takenAt: to, read: !!read,
    curve: [[2, from + HOUR], [endP, to - HOUR]], end: { p: endP, at: to - HOUR },
    tokens: { input: 1, output: 0, cache_creation: 0, cache_read: 0 }, req: 1, cost: 0,
    days: [], projects: [], models: [],
    cover: { pts: 2, firstAt: firstAt == null ? from + HOUR : firstAt, lastAt: to - HOUR, days: 1 },
    tier: TIER
  };
}
const W1 = T0;                   // the fixed Friday the rest of the suite uses
const W2 = T0 + 7 * DAY;
const W3 = T0 + 14 * DAY;

test('with nothing written, there is no page and the two numbers are zero', () => {
  fresh();
  assert.equal(recap.page(), null, 'and not an empty letter: the design refuses a made-up week');
  assert.equal(recap.page(123), null);
  assert.deepEqual(recap.counts(), { n: 0, unread: 0 });
  assert.equal(recap.markRead(123), false, 'nothing to mark');
});

test('the newest letter is the default page, with its title, range and nav', () => {
  fresh({ letters: [row(W1, 75, true), row(W2, 64, false)] });
  const p = recap.page();
  assert.equal(p.letter.id, W2 + 7 * DAY, 'the newest');
  assert.equal(p.title, 'Week of ' + R.label(W2));
  assert.equal(p.range, R.span(W2, W2 + 7 * DAY));
  assert.deepEqual(p.nav, [{ id: W1 + 7 * DAY, label: R.label(W1) }],
    'the other letters, newest first, and never the one being read');
});

test('a letter is asked for by id, and an id the record has lost falls back to the newest', () => {
  fresh({ letters: [row(W1, 75, true), row(W2, 64, true), row(W3, 64, true)] });
  assert.equal(recap.page(W1 + 7 * DAY).letter.from, W1);
  // the same window named a few minutes off, which is how the host stores a reset read twice
  assert.equal(recap.page(W1 + 7 * DAY + 20 * MIN).letter.from, W1, 'the same window');
  assert.equal(recap.page(T0 - 400 * DAY).letter.from, W3, 'a week that has fallen off the end');
  assert.equal(recap.page('not a moment').letter.from, W3);
  const nav = recap.page(W2 + 7 * DAY).nav;
  assert.deepEqual(nav.map((n) => n.label), [R.label(W3), R.label(W1)], 'newest first, minus this one');
  assert.deepEqual(Object.keys(nav[0]).sort(), ['id', 'label'],
    'A DATE AND AN ID AND NO NUMBERS: the page is not given a second week to compare with');
});

test('what page() hands out is a copy, so holding one cannot change the record', () => {
  const box = fresh({ letters: [row(W1, 75, false)] });
  const p = recap.page();
  p.letter.read = true;
  p.letter.end.p = 1;
  p.letter.days.push({ d: '2027-01-01', t: 1, m: 1 });
  assert.equal(box.letters[0].read, false, 'the store is untouched');
  assert.deepEqual(recap.counts(), { n: 1, unread: 1 }, 'and so is what the bubble is told');
  const again = recap.page();
  assert.equal(again.letter.end.p, 75, 'a second read is the stored letter, not the changed one');
  assert.equal(again.letter.days.length, 0);
  assert.notEqual(again.letter, p.letter, 'two calls are two objects');
});

test('a field this version does not read survives the copy', () => {
  // a letter written by a LATER version. A field-by-field rebuild would drop it on the floor, and
  // the page that knows what it is would never see it
  const l = Object.assign(row(W1, 75, true), { mood: 'brisk' });
  fresh({ letters: [l] });
  assert.equal(recap.page().letter.mood, 'brisk');
});

test('marking read writes once, and the second call says nothing happened', () => {
  const box = fresh({ letters: [row(W1, 75, false), row(W2, 64, false)] });
  assert.deepEqual(recap.counts(), { n: 2, unread: 2 });
  assert.equal(recap.markRead(W2 + 7 * DAY), true);
  assert.deepEqual(box.letters.map((l) => l.read), [false, true], 'only the one named');
  assert.deepEqual(recap.counts(), { n: 2, unread: 1 });
  assert.equal(recap.markRead(W2 + 7 * DAY), false, 'already read: no write, so no redraw');
  assert.equal(recap.markRead(T0 - 400 * DAY), false, 'and a letter that is not there is not a write');
  assert.equal(recap.markRead(W1 + 7 * DAY + 20 * MIN), true, 'the same window, named a few minutes off');
  assert.deepEqual(recap.counts(), { n: 2, unread: 0 });
});

test('another window appending is seen, because every door re-reads the record', () => {
  const box = fresh({ letters: [row(W1, 75, true)] });
  assert.deepEqual(recap.counts(), { n: 1, unread: 0 });
  box.letters = box.letters.concat([row(W2, 64, false)]);   // the other VS Code window's write
  assert.deepEqual(recap.counts(), { n: 2, unread: 1 });
  assert.equal(recap.page().letter.from, W2);
  assert.equal(recap.markRead(W2 + 7 * DAY), true);
});

// EACH DOOR'S OWN reload(), WITH NO OTHER DOOR CALLED FIRST. The test above walks through all three
// and counts() is the first of them, so its reload left the record fresh for the two below it:
// taking reload() out of page() or out of markRead() kept the whole suite green (verified by
// mutation, 2026-12-06). These two call one door and nothing else.
test('page() re-reads the record itself, and not because counts() did', () => {
  const box = fresh({ letters: [row(W1, 75, true)] });
  assert.equal(recap.page().letter.from, W1);
  box.letters = box.letters.concat([row(W2, 64, false)]);   // the other VS Code window's write
  assert.equal(recap.page().letter.from, W2, 'the newest letter is the newest one ON DISK');
});

test('markRead() re-reads first, so it cannot save another window\'s letter away', () => {
  // THIS IS THE DANGEROUS ONE. markRead writes the WHOLE array back (globalState has one row per
  // extension), so a stale copy saved over a fresh record does not just miss a letter: it deletes
  // the one the other window wrote, permanently, out of the one record that cannot be rebuilt
  const box = fresh({ letters: [row(W1, 75, false)] });
  box.letters = box.letters.concat([row(W2, 64, false)]);
  assert.equal(recap.markRead(W1 + 7 * DAY), true);
  assert.deepEqual(box.letters.map((l) => l.from), [W1, W2], 'both letters survived the write');
  assert.deepEqual(box.letters.map((l) => l.read), [true, false], 'and only the one named was marked');
});

test('markRead() replaces the row rather than writing into it', () => {
  // WHAT load() HANDS BACK CAN BE THE STORE'S OWN LIVE OBJECT. A globalState memento returns the
  // value it is holding, not a copy of it, so a row this module was given is a row the host is
  // still holding; `letters[i].read = true` would mark it in the host's memory whether or not the
  // write ever reached disk, and page()'s clone() hides that from every other assertion here.
  // So the probe is a save that FAILS: nothing may have changed anywhere
  const live = row(W1, 75, false);
  fresh();                                  // resets the modules, then its stores are replaced
  let tries = 0;
  recap.init({
    letters: { load: () => [live], save: () => { tries++; throw new Error('the state row is locked'); } },
    seen: { load: () => null, save() {} },
    log: () => {}
  });
  assert.equal(recap.markRead(W1 + 7 * DAY), false, 'the write failed, so nothing was marked read');
  assert.equal(tries, 1, 'and it did try');
  assert.equal(live.read, false, 'the row the store is holding never moved');
  assert.deepEqual(recap.counts(), { n: 1, unread: 1 }, 'and the bubble is told what is on disk');
});

test('the day row labels are weekdays, and the one that repeats carries its date', () => {
  // A WEEKLY WINDOW IS 7 x 24h FROM SOME HOUR OF SOME DAY, so it touches EIGHT calendar days and
  // the row's two ends are the same weekday. Eight columns labelled Sat ... Sat read as though one
  // of them had been drawn twice, and the full date is only in the column's hover title
  const keys = ['2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01',
    '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'];
  const eight = keys.map((d) => ({ d, t: 1, m: 1 }));
  assert.deepEqual(R.dayLabels(eight),
    ['Sat 28', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat 5'], 'the repeated weekday, dated');
  // seven days touch seven weekdays, so nothing is ambiguous and nothing carries a figure
  assert.deepEqual(R.dayLabels(eight.slice(0, 7)),
    ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
  // ...and a key that is not a date is a blank label rather than a page that throws: the keys come
  // from usage.js's localDayKey, but a letter is a record a person can hand-edit
  assert.deepEqual(R.dayLabels([{ d: 'x' }, { d: 'two-oh-one' }, {}]), ['', '', '']);
  assert.deepEqual(R.dayLabels(null), [], 'and no rows are no labels');
});

test('the token total is every kind the letter stored, not four named ones', () => {
  assert.equal(R.tokenTotal({ input: 1000, output: 900, cache_creation: 2000, cache_read: 8000 }), 11900);
  // THE POINT OF SUMMING THE OBJECT: the day a fifth kind is stored, a page adding up four names
  // reports a smaller week, in a record nobody re-reads
  assert.equal(R.tokenTotal({ input: 1, output: 2, cache_creation: 3, cache_read: 4, thinking: 5 }), 15);
  assert.equal(R.tokenTotal({}), 0);
  for (const bad of [null, undefined, 7, 'x', { input: 'lots', output: 5 }]) {
    assert.equal(R.tokenTotal(bad), bad && bad.output === 5 ? 5 : 0, 'refused: ' + JSON.stringify(bad));
  }
});

test('the head sentence is the comparison, and it is made here', () => {
  const H = (a, b) => R.headline(row(W2, a, true), b == null ? null : row(W1, b, true));
  assert.equal(H(64, null), 'The week ended at 64%.', 'nothing to compare with: one clause');
  assert.equal(H(64, 75), 'The week ended at 64%, eleven points under the week before.');
  assert.equal(H(75, 64), 'The week ended at 75%, eleven points over the week before.');
  assert.equal(H(64, 64), 'The week ended at 64%, the same as the week before.');
  assert.equal(H(64, 63), 'The week ended at 64%, one point over the week before.', 'singular');
  assert.equal(H(63, 64), 'The week ended at 63%, one point under the week before.');
  assert.equal(H(100, 0), 'The week ended at 100%, a hundred points over the week before.');
  // ...and it never judges, advises or asks. The one rule the letter's voice has
  for (const s of [H(64, null), H(64, 75), H(75, 64), H(64, 64), H(2, 99)]) {
    assert.ok(!/[!?]/.test(s), 'no exclamation and no question: ' + s);
    assert.ok(!/—/.test(s), 'no em dash: ' + s);
    assert.ok(!/\b(should|try|good|bad|too much|well done|careful)\b/i.test(s), 'no verdict: ' + s);
  }
  assert.equal(R.headline({ end: { p: 'x' } }, null), '', 'a letter with no reading says nothing');
  assert.equal(R.headline(null, null), '');
  assert.equal(R.headline({ end: {} }, null), '');
  assert.equal(R.headline({}, null), '');
  // AND EVERY VALUE Number() TURNS INTO A NUMBER, which the first version of this read let
  // through: Number(null) is nought, so an `end.p` of null printed "The week ended at 0%." as a
  // fact about a week, in a record that is written once and can never be corrected. A string and a
  // NaN cannot catch that, because Number() makes NaN of both (the lesson heroPoints was fixed by)
  for (const bad of [null, '', true, [], undefined, NaN]) {
    const tag = ' = ' + JSON.stringify(bad);
    assert.equal(R.headline({ end: { p: bad } }, null), '', 'the week ended at nothing' + tag);
    // ...and the week BEFORE is held to it too. A previous letter with no reading is a week there
    // is nothing to compare with, not a week that ended at nought: through the coercion this read
    // "sixty-four points over the week before", off a figure nobody ever took
    assert.equal(R.headline(row(W2, 64, true), { end: { p: bad } }), 'The week ended at 64%.',
      'nothing to compare with' + tag);
  }
});

test('a figure inside a sentence is a word, and a reading stays a numeral', () => {
  assert.equal(R.words(0), 'zero');
  assert.equal(R.words(1), 'one');
  assert.equal(R.words(19), 'nineteen');
  assert.equal(R.words(20), 'twenty');
  assert.equal(R.words(21), 'twenty-one');
  assert.equal(R.words(70), 'seventy');
  assert.equal(R.words(99), 'ninety-nine');
  assert.equal(R.words(100), 'a hundred');
  // outside the table it falls back to digits rather than to something wrong. Unreachable from a
  // difference of two percentages, which is why the table is allowed to stop at a hundred
  assert.equal(R.words(101), '101');
  assert.equal(R.words(-1), '-1');
  assert.equal(R.words(1.5), '1.5');
  assert.equal(R.words(NaN), 'NaN');
});

test('the dates are one fixed shape, whatever the machine is set to', () => {
  // A LOCALE WOULD MAKE THE DATE ROW'S ALIGNMENT A PROPERTY OF THE PC. Eight of these sit in one
  // row, so what matters is that they are all the same shape
  assert.equal(R.label(Date.UTC(2026, 10, 7, 12, 0)), 'Nov 7');
  assert.equal(R.label(Date.UTC(2026, 0, 1, 12, 0)), 'Jan 1');
  assert.equal(R.label(Date.UTC(2026, 11, 31, 12, 0)), 'Dec 31');
  assert.equal(R.span(Date.UTC(2026, 10, 7, 12, 0), Date.UTC(2026, 10, 14, 12, 0)), 'NOV 7 - NOV 14');
});

test('the empty page states the empty state and names the next reset when it knows it', () => {
  fresh();
  const bare = recap.emptyPage(null);
  assert.equal(bare.title, 'Weekly letter');
  assert.equal(bare.text, 'No week has ended on this PC yet.');
  const next = T0 + 3 * DAY;
  assert.equal(recap.emptyPage(next).text,
    'No week has ended on this PC yet. The weekly window resets on ' + R.label(next) + '.');
  // a reset nobody can read is left out rather than printed as a bad date. `true` is in this list
  // because it was the one value that got through: the read was `Number(nextReset)`, and Number
  // (true) is one, so emptyPage(true) printed "The weekly window resets on Jan 1." -- a date nobody
  // took, in the only sentence this page has. The same coercion, in the one function of this file
  // that had been left reading through it
  for (const bad of [NaN, 0, -1, 1e20, 'soon', undefined, true, '', [], null, '1800000000000']) {
    assert.equal(recap.emptyPage(bad).text, bare.text, 'refused: ' + JSON.stringify(bad));
  }
});

test('the coverage line appears only for a window this PC did not watch the start of', () => {
  assert.equal(R.coverNote(row(W1, 64, true)), '', 'a reading an hour in: the week is covered');
  assert.equal(R.coverNote(row(W1, 64, true, W1 + 24 * HOUR)), '', 'exactly a day: still covered');
  // THE SPAN IN THE SENTENCE IS THE SPAN THE GATE MEASURED, which is first - from and not to -
  // first: the line is there because the start was missed, so what it reports is how much of the
  // start was missed. The old wording decided on one number and printed the other
  assert.equal(R.coverNote(row(W1, 64, true, W1 + 4 * DAY)),
    'The first reading of this window was taken four days after it opened.');
  // ...and the figure is a WORD, like every other figure inside a sentence in this file (words())
  assert.equal(R.coverNote(row(W1, 64, true, W1 + 6.6 * DAY)),
    'The first reading of this window was taken seven days after it opened.');
  // just past the gate: the one case that is singular, and the one that shows the rounding cannot
  // reach nought without a floor being written for it
  assert.equal(R.coverNote(row(W1, 64, true, W1 + 25 * HOUR)),
    'The first reading of this window was taken one day after it opened.', 'singular');
  assert.equal(R.coverNote({ from: 'x', to: 1, cover: { firstAt: 2 } }), '');
  assert.equal(R.coverNote({ from: 1, to: 2 }), '', 'a letter with no cover block');
  assert.equal(R.coverNote(null), '');
  assert.equal(R.coverNote({ from: W1, to: 1, cover: 0 }), '', 'and a cover block that is not one');
  // EVERY VALUE Number() TURNS INTO A NUMBER, on both of the two fields this reads. `from` is the
  // one that printed: Number(null) is nought, so the window's opening landed on the epoch and the
  // sentence read "the first reading of this window was taken 20837 days after it opened", in a
  // permanent record, about a window that opened in 2027
  for (const bad of [null, '', true, [], undefined, NaN]) {
    const tag = ' = ' + JSON.stringify(bad);
    assert.equal(R.coverNote({ from: bad, to: 1, cover: { firstAt: W1 + 4 * DAY } }), '', 'from' + tag);
    assert.equal(R.coverNote({ from: W1, to: 1, cover: { firstAt: bad } }), '', 'firstAt' + tag);
  }
  // ...and the `firstAt` half needs a window that opened BEFORE the epoch to be caught at all,
  // which is the whole reason it is written out here rather than left to the loop above: every
  // value Number() makes a number of lands on nought or one, so against a real 2027 `from` the
  // coerced span comes out negative and the gate closes for the wrong reason. Five days before
  // 1970 is the one `from` that makes the coercion speak
  //
  // AND THE POSITIVE CONTROL STANDS FIRST, because the assertion after it is an empty string and an
  // empty string is also what a fixture that never reached the gate answers: with the same `from`
  // and a real first reading, this one SPEAKS. So the line below reads as "that value was refused"
  // rather than as "the threshold never opened", and the day somebody tidies this `from` up to W1
  // it is this line that fails instead of the next one going quietly vacuous
  assert.equal(R.coverNote({ from: -5 * DAY, to: 1, cover: { firstAt: 0 } }),
    'The first reading of this window was taken five days after it opened.',
    'the fixture is inside the gate, so the refusal below is a refusal');
  assert.equal(R.coverNote({ from: -5 * DAY, to: 1, cover: { firstAt: null } }), '',
    'a first reading that is not a reading');
});

test('a letter that cannot be dated never reaches the page', () => {
  // THE FIRST THING THIS PAGE SAYS IS A DATE, three times over: the tab's own name, the range at
  // the head of the sheet and the row of other weeks. All three go through label() and span(),
  // which are `new Date(Number(ms))`, so a `from` of null drew "Week of Jan 1" and "JAN 1 - JAN 1"
  // -- a fabricated week in a record that cannot be corrected. heroOf already refused to draw such
  // a letter, so the file was reading one field by two standards. The door is saneLetters, and
  // every reader of `from` and `to` is behind it: label() and span() in this file, and heroOf's
  // own three questions, which the door now asks all of (finite, inside Date's range, forwards)
  const box = fresh({
    letters: [Object.assign(row(W1, 75, true), { from: null }), row(W2, 64, false)]
  });
  const p = recap.page();
  assert.equal(p.letter.from, W2, 'the dateable letter is the only one in the record');
  assert.equal(p.range, R.span(W2, W2 + 7 * DAY));
  assert.deepEqual(p.nav, [], 'and the undateable one is not a date in the row either');
  assert.deepEqual(recap.counts(), { n: 1, unread: 1 }, 'nor a letter the bubble counts');
  assert.equal(recap.page(W1 + 7 * DAY).letter.from, W2, 'asking for it by id falls back');
  assert.equal(box.letters.length, 2, 'and reading the record does not rewrite it');
  // ...AND THE NEXT WRITE TAKES IT OFF THE DISK FOR GOOD, which is the other half of this door and
  // was nowhere in this suite: every write here saves the whole array (globalState holds one row
  // per extension), and what the array holds after a reload is the SANE letters. So the row a
  // reader cannot be shown is also a row the record loses the first time anything is marked read.
  // That is the behaviour this feature chose, and with it unasserted the opposite one (keeping the
  // bad row through a write) passed the whole suite
  assert.equal(recap.markRead(W2 + 7 * DAY), true, 'the reader opened the letter they were shown');
  assert.equal(box.letters.length, 1, 'and the undateable row is off the disk, permanently');
  assert.equal(box.letters[0].from, W2);
  assert.equal(box.letters[0].read, true);
});

test('a letter dated past the end of time never reaches the page either', () => {
  // THE SAME DOOR, ON THE HALF OF IT THAT IS ABOUT Date AND NOT ABOUT COERCION. 1e20 is a finite
  // number, so it passed this guard until 2026-12-07 and then printed: new Date(1e20).getMonth() is
  // NaN rather than a throw, so label() answered "undefined NaN" and the tab and the sheet's head
  // said so. It is the same hand-edited value that stopped the panel refreshing through saneSeen
  assert.equal(R.label(1e20), 'undefined NaN', 'what the tab would have been named');
  assert.equal(R.span(1e20, W1), 'UNDEFINED NAN - JAN 15', 'and the head of the sheet');
  const box = fresh({
    letters: [Object.assign(row(W1, 75, true), { from: 1e20 }), row(W2, 64, false)]
  });
  const p = recap.page();
  assert.equal(p.letter.from, W2, 'the datable letter is the only one in the record');
  assert.deepEqual(p.nav, []);
  assert.deepEqual(recap.counts(), { n: 1, unread: 1 });
  assert.equal(box.letters.length, 2, 'reading does not rewrite');
});

test('a letter whose end reading is gone keeps its sheet and loses one sentence', () => {
  // THE DECISION THIS PINS, and it is the one thing the fix above had to choose. `end.p` is the
  // only figure the head sentence has, so a letter without one says NOTHING at the head rather
  // than naming a percentage nobody read. What it does not do is refuse the letter: the days, the
  // tokens, the two lists and the three totals are intact, and a page that denied the letter
  // existed would leave the header's bubble counting one the reader cannot open. An empty head is
  // a sentence lost and not a hole, which is what forecast.js does with no wall to name
  // THE PIN IS A MINUTE LATER THAN THE CURVE'S LAST ROW, which is what a real letter holds: build()
  // takes the LATER of the mark and the curve's tail, and the mark is normally the newer of the
  // two. It read `- HOUR` here, the same moment as row()'s own tail, and that made this test pass
  // for the wrong reason: heroPoints drops a pin that is not later than the curve BEFORE it ever
  // asks whether the pin is a reading, so `Number.isFinite` could be rewritten as the coercing kind
  // with the whole suite green (mutation, 2026-12-07). A minute later and the finiteness check is
  // the only thing standing between this letter and a third point at [null, at]
  const l = Object.assign(row(W2, 64, false), { end: { p: null, at: W2 + 7 * DAY - MIN } });
  fresh({ letters: [l] });
  const p = recap.page();
  assert.equal(p.head, '', 'no reading, no head sentence');
  assert.equal(p.title, 'Week of ' + R.label(W2), 'and the week is still named');
  assert.equal(p.range, R.span(W2, W2 + 7 * DAY));
  assert.equal(p.letter.req, 1, 'and the rest of the record is still on the page');
  assert.equal(p.tok, 1);
  assert.deepEqual(recap.counts(), { n: 1, unread: 1 });
  // the curve's end pin is dropped by the same rule, so the chart and the head cannot disagree
  // about whether that reading happened. The pin stands a minute PAST the curve's last row here
  // (see above), so the only thing dropping it is that `null` is not a percentage
  assert.equal(R.heroPoints(l).length, 2, 'the pin is not a reading either');
  assert.deepEqual(R.heroPoints(l).map((q) => q[1] - W2),
    [HOUR, 7 * DAY - HOUR], 'and what is left is the stored curve, both rows of it');
  assert.equal(p.thin, 'Two readings of the account\'s percentage were taken in this window.',
    'so the page is not silent: the line that counts the readings still speaks');
});

test('a letter written by the writing side above reads back as a page', async () => {
  // THE TWO SIDES ON ONE RECORD, which is the only assertion here that would catch the writing side
  // and the reading side disagreeing about a field name
  const A = T0, B = T0 + 7 * DAY, C = T0 + 14 * DAY;
  const box = fresh({ seen: { reset: A, p: 40, at: A - MIN } });
  curveFor(A, 40, 1, A - 40 * HOUR, HOUR);
  assert.equal(await reading(1, B, A + MIN), true, 'the first week is written');
  curveFor(B, 15, 41, B - 55 * HOUR, HOUR);
  assert.equal(await reading(1, C, B + MIN), true, 'and the second');
  assert.equal(box.letters.length, 2);
  const p = recap.page();
  assert.equal(p.letter.id, B, 'the newest');
  assert.equal(p.title, 'Week of ' + R.label(p.letter.from));
  assert.equal(p.range, R.span(p.letter.from, p.letter.to));
  assert.equal(p.head, 'The week ended at 55%, fifteen points over the week before.');
  assert.equal(p.note, '', 'a week watched from the start carries no coverage line');
  assert.deepEqual(p.nav, [{ id: A, label: R.label(T0 - 7 * DAY) }]);
  assert.deepEqual(recap.counts(), { n: 2, unread: 2 }, 'a letter is written unread');
  assert.equal(recap.markRead(p.letter.id), true);
  assert.deepEqual(recap.counts(), { n: 2, unread: 1 });
});

// ---------------------------------------------------------------------------------------------
// 7. the hero curve
// ---------------------------------------------------------------------------------------------
// TWO MEASURED NUMBERS DECIDE WHAT THIS CHART LOOKS LIKE and both of them are in recap.js with the
// measurement written beside them. A measurement a comment claims and nothing checks is the defect
// this repository carried for nineteen releases, so they are checked here, at both sides of each.
//
// What is asserted is the HOST's answer and not a rendered picture: whether two readings have a
// stretch nobody watched between them is a statement about the week, and the page is handed the
// answer (letterview.js draws it, and test/letter.test.js runs that file over this shape).

// A letter with a curve written out moment by moment. `pairs` is [p, hours-after-the-open]
function withCurve(pairs, endPair) {
  const from = W1, to = W1 + 7 * DAY;
  const curve = pairs.map(([p, h]) => [p, from + Math.round(h * HOUR)]);
  const e = endPair ? { p: endPair[0], at: from + Math.round(endPair[1] * HOUR) }
    : { p: curve[curve.length - 1][0], at: curve[curve.length - 1][1] };
  return { v: 1, id: to, from, to, takenAt: to, read: false, curve, end: e,
    tokens: {}, req: 0, cost: 0, days: [], projects: [], models: [],
    cover: { pts: curve.length, firstAt: curve[0][1], lastAt: e.at, days: 0 }, tier: TIER };
}
const gaps = (h) => h.runs.map((r) => r.gap);
const atHours = (h, v) => Math.round((v - h.from) / HOUR * 100) / 100;

test('six hours is the line between a solid segment and a dashed one, on both sides of it', () => {
  assert.equal(R.MAX_GAP_MS, 6 * HOUR, 'the threshold this suite is written against');
  // five hours fifty-nine, six exactly, six and a minute: the first two are watched and the third
  // is not. The boundary is the one a comparison can be written the wrong way round at
  const h = R.heroOf(withCurve([[2, 0], [3, 5.9833], [4, 11.9833], [5, 18.0167]]));
  assert.deepEqual(gaps(h), [0, 1], 'one solid run of two segments, then the gap');
  assert.deepEqual(h.runs[0].pts.map((q) => atHours(h, q[1])), [0, 5.98, 11.98],
    'five hours fifty-nine and six hours exactly are both inside the solid run');
  assert.deepEqual(h.runs[1].pts.map((q) => atHours(h, q[1])), [11.98, 18.02],
    'and six hours and two minutes is a run of its own');
  // THE RUNS SHARE A POINT, which is what keeps the line joined across a gap: what changes there is
  // the stroke and not the path. A gap drawn as a break would say the curve stopped
  assert.deepEqual(h.runs[0].pts[h.runs[0].pts.length - 1], h.runs[1].pts[0], 'joined');
});

test('a gap in the middle leaves a solid run on either side of it', () => {
  const h = R.heroOf(withCurve([[2, 0], [3, 2], [4, 4], [5, 16], [6, 18], [7, 20]]));
  assert.deepEqual(gaps(h), [0, 1, 0], 'solid, dashed, solid');
  assert.equal(h.runs[0].pts.length, 3);
  assert.equal(h.runs[1].pts.length, 2, 'a gap is always one segment of its own');
  assert.equal(h.runs[2].pts.length, 3);
});

test('the curve ends at the last reading and not at the last rise', () => {
  // the week went quiet twenty hours before it closed: forecast.js has no row for those hours and
  // `end` is the reading that was still being taken (recap.js, build)
  const h = R.heroOf(withCurve([[2, 0], [3, 2], [4, 4], [5, 6]], [5, 148]));
  const last = h.runs[h.runs.length - 1].pts.slice(-1)[0];
  assert.deepEqual([last[0], atHours(h, last[1])], [5, 148], 'the curve reaches the end pin');
  assert.deepEqual(h.last, { p: 5, at: W1 + 148 * HOUR, label: '5%' }, 'and so does the point drawn');
  assert.equal(h.runs[h.runs.length - 1].gap, 1, 'a 142-hour flat tail is not a watched stretch');
  // ...and a pin that is NOT later than the curve adds nothing: build() already took the newer of
  // the two, so an equal one here is the same reading twice
  const g = R.heroOf(withCurve([[2, 0], [3, 2], [4, 4], [5, 6]], [5, 6]));
  assert.equal(R.heroPoints(withCurve([[2, 0], [3, 2], [4, 4], [5, 6]], [5, 6])).length, 4);
  assert.deepEqual(g.last, { p: 5, at: W1 + 6 * HOUR, label: '5%' });
});

test('under four readings there is no curve at all, and a sentence says how few there were', () => {
  assert.equal(R.MIN_HERO_PTS, 4);
  const three = withCurve([[2, 0], [3, 2], [4, 4]]);
  assert.equal(R.heroOf(three), null, 'three readings are not a shape');
  assert.equal(R.thinNote(three),
    'Three readings of the account\'s percentage were taken in this window.');
  // the fourth is the first one drawn, and the sentence goes away with it
  const four = withCurve([[2, 0], [3, 2], [4, 4], [5, 6]]);
  assert.ok(R.heroOf(four), 'four is a curve');
  assert.equal(R.thinNote(four), '', 'and then nothing is said about how many there were');
  // THE SINGULAR IS NOT THE DESIGN'S, which wrote only the plural: a window a machine was on for
  // one poll of is a window this product can be installed in the middle of
  assert.equal(R.thinNote(withCurve([[61, 3]])),
    'One reading of the account\'s percentage was taken in this window.');
  assert.equal(R.thinNote(withCurve([[2, 0], [3, 2]])),
    'Two readings of the account\'s percentage were taken in this window.');
  // ...and a letter with no curve left at all says nothing rather than saying nought
  assert.equal(R.thinNote({ from: W1, to: W1 + 7 * DAY, curve: [] }), '');
});

test('the host sends no vertical rules, because the two charts share no coordinate', () => {
  const h = R.heroOf(withCurve([[2, 0], [3, 2], [4, 4], [5, 6]]));
  // SIX DAY BOUNDARIES WERE SENT FROM HERE UNTIL 2026-12-07, and heroOf's own header says at
  // length why they went: the day row under the curve is seven or eight NAMED cells with its own
  // origin and its own y, so an unlabelled rule above a named column is an invitation to read one
  // coordinate across both. What is asserted is an ABSENCE, because an absence is the thing a
  // later tidy-up fills in: a bare axis reads as an oversight to whoever did not read the header
  assert.ok(!('ticks' in h), 'the field is gone and not left empty to be filled in');
  assert.deepEqual(Object.keys(h).sort(), ['from', 'last', 'runs', 'to'],
    'the whole of what heroOf answers: the domain, the runs and the one point');
  // ...and a span no week could have is still answered, which is what the removed cap was for
  const wide = withCurve([[2, 0], [3, 2], [4, 4], [5, 6]]);
  wide.to = wide.from + 400 * DAY;
  assert.ok(R.heroOf(wide), 'a 400 day span draws a curve and asks for no rules to be counted');
});

test('a hand-edited curve cannot make a shape out of nothing', () => {
  const base = withCurve([[2, 0], [3, 2], [4, 4], [5, 6]]);
  assert.equal(R.heroOf(Object.assign({}, base, { curve: 'nope' })), null);
  assert.equal(R.heroOf(Object.assign({}, base, { from: null })), null, 'no x domain, no curve');
  assert.equal(R.heroOf(Object.assign({}, base, { to: base.from })), null, 'and none of zero width');
  // pairs that are not pairs, and a moment that does not move forward: the gap arithmetic reads
  // the difference between neighbours, so a series that does not rise is dropped to one that does.
  //
  // AND FOUR VALUES Number() WOULD TURN INTO A NUMBER, which is what this fixture was missing: it
  // held a string and a NaN, and Number() makes NaN of both, so heroPoints's Number.isFinite could
  // be rewritten as the coercing kind with the whole suite green (mutation, 2026-12-07). Number
  // (null) and Number('') and Number([]) are nought and Number(true) is one, so under that
  // rewrite each of these pairs reaches the plot: the two that stand FIRST are the ones that
  // matter most, because an empty series is a series the rising check cannot drop anything from,
  // and a [null, null] admitted there draws a ghost point in the plot's bottom left corner
  const messy = Object.assign({}, base, {
    curve: [[1, null], [null, null], [2, base.from], 'x', [3, base.from + HOUR],
      ['', base.from + 85 * MIN], [4, base.from], [5, NaN], [true, base.from + 95 * MIN],
      [6, base.from + 2 * HOUR], [[], base.from + 150 * MIN], [7, base.from + 3 * HOUR]]
  });
  const h = R.heroOf(messy);
  // the four pairs that rise, and then base's own end pin, which is later than all of them
  assert.equal(R.heroPoints(messy).length, 5);
  assert.deepEqual(R.heroPoints(messy).map((q) => q[0]), [2, 3, 6, 7, 5],
    'every percentage drawn is a number this file wrote, and nothing Number() made one of');
  assert.deepEqual(h.runs[0].pts.map((q) => q[0]), [2, 3, 6, 7, 5]);
});

test('page() carries the curve and the sentence that stands in for it', () => {
  // row() writes a two-point curve, which is the thin state end to end through the real door
  fresh({ letters: [row(W1, 75, true), row(W2, 64, false)] });
  const p = recap.page();
  assert.equal(p.hero, null, 'two readings draw no curve');
  assert.equal(p.thin, 'Two readings of the account\'s percentage were taken in this window.');
  // ...and a letter with a curve in it carries the runs instead, with nothing said about how few
  const long = withCurve([[2, 0], [3, 2], [4, 4], [5, 6], [6, 30]]);
  long.id = W3 + 7 * DAY; long.from = W3; long.to = W3 + 7 * DAY;
  long.curve = long.curve.map(([q, at]) => [q, at - W1 + W3]);
  long.end = { p: 6, at: W3 + 30 * HOUR };
  fresh({ letters: [long] });
  const q = recap.page();
  assert.equal(q.thin, '');
  assert.deepEqual(q.hero.runs.map((r) => r.gap), [0, 1]);
  assert.equal(q.hero.last.label, '6%');
  assert.equal(q.hero.from, W3);
});

(async () => {
  let failed = 0;
  for (const t of tests) {
    try { await t.fn(); console.log('PASS ' + t.name); }
    catch (e) { failed++; console.log('FAIL ' + t.name + '\n  ' + (e && e.stack || e)); }
  }
  console.log(failed ? failed + ' of ' + tests.length + ' FAILED' : 'ALL ' + tests.length + ' PASSED');
  process.exit(failed ? 1 : 0);
})();
