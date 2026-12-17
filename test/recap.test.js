// The letter a finished week leaves behind: when one is written, and the six ways it is refused.
// node's assert only. Run: node test/recap.test.js
//
// Nothing under ~/.claude is read: weekly.js is pointed at an empty temp directory, so every letter
// here has a real (zero) aggregation and a real curve. The curve is what the ORDER is about: it is
// no longer stored (1.54.0), but `end` and `cover` are read off it, so it is still copied.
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
const P = require(path.join(ROOT, 'recappage.js'));
const Pi = P._internal;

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

test('a weekly reset writes one letter, read off a curve that is not empty', async () => {
  const box = fresh();
  const A = T0, B = T0 + 7 * DAY;
  // six hours of readings inside the window that is about to end
  for (let i = 0; i <= 6; i++) await reading(40 + i, A, A - 6 * HOUR + i * HOUR);
  assert.deepEqual(box.letters, [], 'nothing is written while the window runs');

  // the reset: a new reset moment, and the percentage back near zero
  assert.equal(await reading(2, B, A + MIN), true);
  assert.equal(box.letters.length, 1);
  const l = box.letters[0];

  // THE CURVE WAS COPIED WHOLE AND IS NOT STORED (1.54.0: nothing draws it). What the letter keeps
  // of it is how many readings there were, when the first was taken, and the last real reading
  assert.ok(!('curve' in l), 'the curve is not part of a V2 letter');
  assert.equal(l.cover.pts, 7, 'seven readings, each a point higher than the last');
  assert.equal(l.cover.firstAt, A - 6 * HOUR);
  assert.deepEqual(l.end, { p: 46, at: A }, 'the last real reading of the window');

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
  assert.deepEqual(l.agents, []);
  assert.deepEqual(l.kc, { input: 0, output: 0, cache_creation: 0, cache_read: 0 });
  assert.ok(!('kl' in l), 'no kind ran on local models only, so the field is not written');
  // THE HOURS, DENSE: one slot per hour of the window, all of them nought in an empty directory
  assert.equal(l.hours.t.length, 168, 'seven days of hours');
  assert.equal(l.hours.c.length, 168);
  assert.ok(l.hours.t.every((v) => v === 0));
  assert.ok(!('days' in l), 'the day rows are not stored: the hours hold everything they held');
  assert.deepEqual(l.cover, { pts: 7, firstAt: A - 6 * HOUR, since: A - 7 * DAY },
    'written at the reset, so every hour of it is still backed by transcripts');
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
  assert.equal(l.cover.pts, 5, 'the restored series was copied whole');
  // the mark is two hours newer than the last rise, so IT is the end
  assert.deepEqual(l.end, { p: 61, at: A - 2 * HOUR });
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
  assert.ok(l.end.at >= A - 3 * HOUR, 'never behind the last rise, which is A - 3h here');
  assert.equal(l.cover.pts, 4);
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
    // and the same ceiling reaches the rankings and the hours, which are read off the same loop
    assert.equal(l.projects.length, 1);
    assert.equal(l.projects[0].t, 1000);
    assert.equal(l.models[0].t, 1000);
    assert.equal(l.hours.t.reduce((a, v) => a + v, 0), 1000, 'the hours hold the old week and nothing else');
    // ...in the slot of the hour it ran: three hours before the reset is index 168 - 3
    assert.equal(l.hours.t[165], 1000);
    const cents = Math.round(weekly.costOf('claude-opus-5-5', { input: 1000, output: 0, cache_creation: 0, cache_read: 0 }) * 100);
    assert.equal(l.hours.c[165], cents, 'and its cost in whole cents');
    // one main session ran, and it is the only agent
    assert.deepEqual(l.agents, [{ k: 'main', t: 1000, c: l.cost, r: 1 }]);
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
  // the curve is not stored, so what proves it was copied whole is what the letter read off it
  assert.equal(box.letters[0].cover.pts, 6, 'and it is the whole curve, not a tail of it');
  assert.equal(box.letters[0].cover.firstAt, A - 12 * HOUR, 'from its first row');
  assert.deepEqual(box.letters[0].end, { p: 61, at: A - HOUR }, 'to the mark, which is newer than its last');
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
  // "Jan 1" in the row of other weeks. Since 1.54.0 the page also lays the hour grid between them
  // (recappage.js, hourGrid), which asks only whether `to - from` is a span it can lay, so this
  // door is the one place both fields are asked whether they are numbers at all.
  //
  // Every value Number() turns INTO a number is in this list, which is the only spelling that can
  // tell a coercing guard from this one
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
  // ...AND THE WEEK HAS TO RUN FORWARDS. The hour grid is laid between the same two fields
  // (recappage.js, hourGrid), so the door asks all three of its questions rather than two: span() prints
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
  // 0%." in a record that is written once and can never be corrected (the head sentence went in
  // 1.54.0; the same nought would now be the limit figure). Guarding it where it is drawn is not
  // enough on its own, because the same nought reaches the curve through forecast.js and build()
  // takes the LATER of the mark and the curve's tail.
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
test('the worst week is a few KB, so eight of them stay under a tenth of 500KB', () => {
  // THE WORST LETTER THAT CAN EXIST, built through the real build(): every one of the window's 168
  // hours active at a nine-digit token count and five-digit cents (a cache-read-heavy hour of a
  // billion tokens costs about $500), and all three lists at their twelve-row ceiling (the top six
  // by tokens and the top six by cost, disjoint) with names of 255 characters, the longest a folder
  // name can be, which build() cuts to NAME_BYTES. ASCII is the longest a cut name comes out (a
  // wider character leaves a byte or two of the budget unused). The curve is the longest
  // forecast.js can hold, 101 rows, and none of it is stored
  const A = T0, from = A - 7 * DAY;
  const name = (i) => ('project-folder-name-' + i).padEnd(255, 'x');
  const ent = (i) => ({ key: name(i), name: name(i), tokens: 99999999999, cost: 99999.9999, local: 0, runs: 999 });
  const twelve = () => Array.from({ length: 12 }, (_, i) => ent(i));
  const hours = Array.from({ length: 168 }, (_, i) => [i, 999999999, 99999]);
  const types = ['input', 'output', 'cache_creation', 'cache_read']
    .map((kind) => ({ kind, tokens: 99999999999, cost: 99999.9999, local: true }));
  const big = 99999999999;
  const r = {
    from,
    total: { input: big, output: big, cache_creation: big, cache_read: big, req: 9999999, cost: 999999.9999 },
    detail: { hours, projects: twelve(), models: twelve(), agents: twelve(), types }
  };
  const curve = Array.from({ length: 101 }, (_, i) => [i, from + i * HOUR]);
  const l = R.build({ reset: A, p: 100, at: A }, curve, A + MIN, TIER, r);
  assert.equal(l.hours.t.length, 168, 'every hour of the week');
  assert.ok(l.hours.t.every((v) => v === 999999999), 'and every one of them at the nine-digit ceiling');
  assert.equal(l.projects.length, 12);
  assert.equal(l.kl.length, 4);
  assert.ok(!('curve' in l));
  // every name at the ceiling and none past it, so this IS the worst a letter's names can be
  const names = l.projects.map((e) => e.n).concat(l.models.map((e) => e.n), l.agents.map((e) => e.k));
  assert.equal(names.length, 36);
  for (const n of names) assert.equal(Buffer.byteLength(JSON.stringify(n)) - 2, R.NAME_BYTES, n);
  // bytes, which is what the state row is measured in (and what a non-ASCII name costs more of)
  const bytes = Buffer.byteLength(JSON.stringify(l));
  // MEASURED 6,233 BYTES (2026-12-17; 5,945 before names were cut, when the test assumed 32-character
  // names and a 255-character one made 13,973), against 2,517 for a V1 letter with its 101-row curve and no
  // names counted at all. THE ROW THIS IS A FRACTION OF MOVES (555,843 bytes on 2026-12-06 and
  // 500,461 the day after), so the bound is written under the smaller: eight letters have to stay
  // under a tenth of 500KB, or the once-a-week letter becomes a real share of the row that every
  // other write in the extension rewrites whole. The per-letter cap is that bound over eight
  assert.ok(bytes * R.MAX_LETTERS < 0.1 * 500 * 1024, 'eight letters are ' + (bytes * 8) + ' bytes');
  assert.ok(bytes < 0.1 * 500 * 1024 / R.MAX_LETTERS, 'one letter is ' + bytes + ' bytes');
  // ...and the dense hours are the cheaper encoding exactly here, which is why they are dense
  const sparse = JSON.stringify(hours).length;
  assert.ok(JSON.stringify(l.hours).length < sparse, 'dense ' + JSON.stringify(l.hours).length + ' against sparse ' + sparse);
});

// A NAME IS CUT BY THE BYTES IT IS STORED IN, ON A WHOLE CHARACTER. A cut by characters would let a
// name of wide characters (three bytes each in Korean, four outside the basic plane, six for a
// control character once JSON escapes it) cost several times the budget, which is the one way the
// worst letter above could be beaten
test('a long name is cut to its byte budget, on a whole character, and says it was cut', () => {
  const bytesOf = (s) => Buffer.byteLength(JSON.stringify(s)) - 2;
  assert.equal(R.clipName('notes'), 'notes', 'a short name is kept as it is');
  assert.equal(R.clipName(null), '');
  const ascii = 'x'.repeat(R.NAME_BYTES);
  assert.equal(R.clipName(ascii), ascii, 'a name exactly at the budget is not cut');
  for (const ch of ['x', '한', '\u{20000}', '\u0001', '"', '\\']) {
    const cut = R.clipName(ch.repeat(255));
    assert.ok(bytesOf(cut) <= R.NAME_BYTES, JSON.stringify(cut) + ' is ' + bytesOf(cut) + ' bytes');
    assert.ok(cut.endsWith('…'), 'a cut name says so');
    const kept = cut.slice(0, -1);
    assert.equal(kept, ch.repeat(Array.from(kept).length), 'cut on a whole character: ' + JSON.stringify(cut));
    assert.ok(Array.from(kept).length > 0);
  }
});

// THE WINDOW'S HOURS COUNT FROM ITS FIRST WHOLE HOUR, which is weekly.js's rule (hourBase) and the
// only copy of it. Every other fixture here resets on the hour, where that hour and the window's
// opening are one moment; a reset at :20 is where counting from the wrong hour shows, both in the
// slots build() lays and in where the page puts them
test('a reset at :20: the stored hours and the grid both start at the next whole hour', () => {
  const A = T0 + 20 * MIN, from = A - 7 * DAY;
  const r = {
    from,
    total: { input: 900, output: 0, cache_creation: 0, cache_read: 0, req: 3, cost: 0.09 },
    detail: { hours: [[0, 100, 1], [2, 300, 3], [167, 500, 5]], projects: [], models: [], agents: [], types: [] }
  };
  const l = R.build({ reset: A, p: 50, at: A }, [[1, from + HOUR], [50, A - MIN]], A + MIN, TIER, r);
  assert.equal(l.hours.t.length, 168, 'the last slot is the hour the reset falls in');
  assert.deepEqual([l.hours.t[0], l.hours.t[2], l.hours.t[167]], [100, 300, 500]);
  const g = Pi.hourGrid(l);
  assert.equal(g.base, from + 40 * MIN);
  assert.equal(g.cells.find((c) => c.t === 100).at, from + 40 * MIN, 'the first slot is the first whole hour');
  assert.equal(g.cells.find((c) => c.t === 500).at, from + 40 * MIN + 167 * HOUR, 'and the last is the reset\'s');
  assert.ok(g.cells.every((c) => c.at >= from && c.at < A), 'no cell is drawn outside the window');
});

// A LETTER WRITTEN LATE has lost the window's first hours: weekly.js reads eight days back, so a
// letter written thirty hours after its reset can only vouch for the hours from six hours after the
// window opened. build() works that moment out itself; every page-side test hands it in by hand
test('a letter written thirty hours late says its hours start six hours into the window', () => {
  const A = T0, from = A - 7 * DAY;
  const r = {
    from,
    total: { input: 100, output: 0, cache_creation: 0, cache_read: 0, req: 1, cost: 0.01 },
    detail: { hours: [[100, 100, 1]], projects: [], models: [], agents: [], types: [] }
  };
  const curve = [[1, from + HOUR], [50, A - MIN]];
  assert.equal(R.build({ reset: A, p: 50, at: A }, curve, A + MIN, TIER, r).cover.since, from, 'on time');
  assert.equal(R.build({ reset: A, p: 50, at: A }, curve, A + 30 * HOUR, TIER, r).cover.since, from + 6 * HOUR);
});

// `l: 1` IS FOR A ROW THAT RAN ONLY ON LOCAL MODELS. A project that ran a local model AND Claude has
// a real cost, so in dollars it is a figure with a bar, ranked with the rest, and not `local`
test('a row that ran partly on a local model is not a local row', () => {
  const A = T0, from = A - 7 * DAY;
  const r = {
    from,
    total: { input: 1600, output: 0, cache_creation: 0, cache_read: 0, req: 2, cost: 0.5 },
    detail: {
      hours: [[3, 1600, 50]],
      projects: [{ key: 'mix', name: 'mix', tokens: 1000, cost: 0.5, local: 400 },
        { key: 'qwen-only', name: 'qwen-only', tokens: 600, cost: 0, local: 600 }],
      models: [], agents: [], types: []
    }
  };
  const l = R.build({ reset: A, p: 50, at: A }, [[1, from + HOUR], [50, A - MIN]], A + MIN, TIER, r);
  assert.equal(l.projects[0].l, undefined, 'partly local');
  assert.equal(l.projects[1].l, 1, 'wholly local');
  const rows = P.compose(l, null).units.usd.lists[0][0].rows;
  assert.deepEqual(rows.map((x) => [x.n, x.v, x.local]), [['mix', '$0.50', false], ['qwen-only', 'local', true]]);
});

// ---------------------------------------------------------------------------------------------
// 6. the reading side
// ---------------------------------------------------------------------------------------------
// There was no reader when the writing above was built, on purpose (recap.js says why). This is
// what the page asks for, and every assertion here is about one of two things: that the figures
// and sentences are made on the HOST (recap.js and recappage.js) and not on the page, and that what
// is handed out is a copy.

// A letter as the store holds one. `id` is the reset moment, which is what every door below takes.
// It is a V1 letter, the shape every reader who updates to 1.54.0 already has on disk: the doors
// do not care which version wrote a row, and the page has to draw both (see section 7 for V2)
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
  assert.equal(p.title, 'Weekly Recap \u00b7 ' + R.label(W2));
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

test('the comparison with last week is made here, as words, and never judges', () => {
  // THE "VS" LINE UNDER EACH FIGURE. Its arithmetic is the host's (recappage.js, vs): a page that
  // subtracted two weeks itself would be the screen deciding what the week meant
  const vs = Pi.vs;
  assert.equal(vs(82, 100), '−18% vs last week', 'the minus is a minus sign, not a hyphen');
  assert.equal(vs(113, 100), '+13% vs last week');
  assert.equal(vs(100, 100), 'same as last week');
  assert.equal(vs(1004, 1000), 'same as last week', 'under half a per cent rounds to the same');
  assert.equal(vs(0, 0), 'same as last week');
  assert.equal(vs(5, 0), '', 'growth from nothing is not a percentage, so nothing is said');
  for (const bad of [null, '', true, [], undefined, NaN, '5']) {
    assert.equal(vs(5, bad), '', 'nothing to compare with = ' + JSON.stringify(bad));
    assert.equal(vs(bad, 5), '', 'and nothing to compare = ' + JSON.stringify(bad));
  }
  // ...and it never judges, advises or asks. The one rule the recap's voice has
  for (const t of [vs(82, 100), vs(113, 100), vs(100, 100)]) {
    assert.ok(!/[!?]/.test(t), 'no exclamation and no question: ' + t);
    assert.ok(!/—/.test(t), 'no em dash: ' + t);
    assert.ok(!/\b(should|try|good|bad|too much|well done|careful)\b/i.test(t), 'no verdict: ' + t);
  }
  // THE LIMIT FIGURE AND ITS METER, through the real door, with last week as the letter before
  fresh({ letters: [row(W1, 75, true), row(W2, 64, false)] });
  const lim = recap.page().view.sum[0];
  assert.equal(lim.v, '64%');
  assert.equal(lim.d, 'last week 75%');
  assert.deepEqual(lim.meter, { w: 64, tick: 75, aria: 'Week ended at 64% of the weekly limit; last week ended at 75%' });
  // AND A PREVIOUS LETTER WITH NO READING IS A WEEK THERE IS NOTHING TO COMPARE WITH, not a week
  // that ended at nought: Number(null) is nought, which is the coercion this file keeps closing
  for (const bad of [null, '', true, [], undefined, NaN]) {
    const prev = Object.assign(row(W1, 75, true), { end: { p: bad, at: W2 } });
    fresh({ letters: [prev, row(W2, 64, false)] });
    const c = recap.page().view.sum[0];
    assert.equal(c.d, '', 'no "last week" line = ' + JSON.stringify(bad));
    assert.equal(c.meter.tick, null, 'and no tick');
  }
});

test('the figures are one fixed shape, and a dollar figure does not round a cheap week to nothing', () => {
  assert.equal(Pi.fmtBig(670356000), '670M');
  assert.equal(Pi.fmtBig(6200000), '6.2M');
  assert.equal(Pi.fmtBig(56000), '56k');
  assert.equal(Pi.fmtBig(999), '999');
  // a figure that rounds into the next unit is written in it (a row total of 999,6xx was drawn
  // as "1000k" in the first render of this page)
  assert.equal(Pi.fmtBig(999.6), '1k');
  assert.equal(Pi.fmtBig(999600), '1M');
  assert.equal(Pi.fmtBig(999499), '999k');
  assert.equal(Pi.fmtBig(999.6e6), '1B');
  assert.equal(Pi.fmtBig(999.4e6), '999M');
  assert.equal(Pi.dollars(306.4), '$306');
  assert.equal(Pi.dollars(1234), '$1,234');
  assert.equal(Pi.dollars(4.1), '$4.1');
  assert.equal(Pi.dollars(1), '$1');
  assert.equal(Pi.dollars(0.45), '$0.45');
  assert.equal(Pi.dollars(0.001), '<$0.01', 'something ran, and it was not free');
  assert.equal(Pi.dollars(0), '$0');
  assert.equal(Pi.share(98, 100), '98%');
  assert.equal(Pi.share(0.9, 100), '0.9%');
  assert.equal(Pi.share(0.01, 100), '<0.1%');
  assert.equal(Pi.share(1, 0), '', 'a share of nothing is not a figure');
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
  assert.equal(bare.title, 'Weekly Recap');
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

test('hours the transcripts no longer held are not drawn, and one sentence says so', () => {
  // A WINDOW WRITTEN DAYS AFTER IT ENDED: weekly.js keeps eight days of hours, so the oldest of
  // them had been pruned when the letter was written (recap.js, build, cover.since). Those cells
  // are not nought, they are unknown, so they are not drawn at all and the host says why
  const from = W1, since = W1 + 2 * DAY;
  const l = v2At(from, [[60, 1000, 10]], { cover: { pts: 3, firstAt: from + HOUR, since } });
  const v = P.compose(l, null);
  const heat = v.units.tok.when;
  const drawn = heat.rows.reduce((a, r) => a + r.cells.filter(Boolean).length, 0);
  assert.equal(drawn, 168 - 48, 'two days of the window are left out');
  assert.equal(v.note, 'Hours before ' + heat.rows[heat.rows.findIndex((r) => r.cells.some(Boolean))].label
    + ' ' + clock(since) + ' are left out: this recap was written more than a day after the week ended,'
    + ' and only the last eight days of transcripts are read.');
  // ...and a window written at its reset says nothing about it
  assert.equal(P.compose(v2At(from, [[60, 1000, 10]]), null).note, '');
  // the sentence is a description and nothing more
  assert.ok(!/[!?]/.test(v.note) && !/—/.test(v.note));
});

test('a letter that cannot be dated never reaches the page', () => {
  // THE FIRST THING THIS PAGE SAYS IS A DATE, three times over: the tab's own name, the range at
  // the head of the sheet and the row of other weeks. All three go through label() and span(),
  // which are `new Date(Number(ms))`, so a `from` of null drew "Week of Jan 1" and "JAN 1 - JAN 1"
  // -- a fabricated week in a record that cannot be corrected. The door is saneLetters, and every
  // reader of `from` and `to` is behind it: label() and span(), and the hour grid that is laid
  // between the two (recappage.js, hourGrid). It asks three questions of them: finite, inside
  // Date's range, and forwards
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

test('a letter whose end reading is gone keeps its sheet and loses one figure', () => {
  // THE DECISION THIS PINS. `end.p` is the limit figure, so a letter without one draws three
  // figures rather than a percentage nobody read. What it does not do is refuse the letter: the
  // tokens, the hours and the lists are intact, and a page that denied the letter existed would
  // leave the header's bubble counting one the reader cannot open
  for (const bad of [null, '', true, [], undefined, NaN]) {
    const l = Object.assign(row(W2, 64, false), { end: { p: bad, at: W2 + 7 * DAY - MIN } });
    fresh({ letters: [l] });
    const p = recap.page();
    assert.deepEqual(p.view.sum.map((c) => c.k), ['tokens on this PC', 'requests', 'API-equivalent'],
      'no reading, no limit figure = ' + JSON.stringify(bad));
    assert.equal(p.title, 'Weekly Recap · ' + R.label(W2), 'and the week is still named');
    assert.equal(p.range, R.span(W2, W2 + 7 * DAY));
    assert.equal(p.view.sum[0].v, '1', 'and the rest of the record is still on the page');
    assert.deepEqual(recap.counts(), { n: 1, unread: 1 });
  }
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
  assert.equal(p.letter.v, 2, 'written by this version');
  assert.equal(p.title, 'Weekly Recap \u00b7 ' + R.label(p.letter.from));
  assert.equal(p.range, R.span(p.letter.from, p.letter.to));
  // the week before is the first letter, whose window closed where this one opened
  assert.equal(p.view.sum[0].v, '55%');
  assert.equal(p.view.sum[0].d, 'last week 40%');
  // an empty projects directory: no tokens on this PC, so the blocks give way to one sentence
  assert.equal(p.view.blank, Pi.BLANK);
  assert.equal(p.view.units, null);
  assert.equal(p.view.note, '', 'a week written at its reset carries no retention line');
  assert.deepEqual(p.nav, [{ id: A, label: R.label(T0 - 7 * DAY) }]);
  assert.deepEqual(recap.counts(), { n: 2, unread: 2 }, 'a letter is written unread');
  assert.equal(recap.markRead(p.letter.id), true);
  assert.deepEqual(recap.counts(), { n: 2, unread: 1 });
});

// ---------------------------------------------------------------------------------------------
// 7. the page's composition (recappage.js)
// ---------------------------------------------------------------------------------------------
// EVERYTHING THE PAGE DRAWS IS DECIDED HERE: the levels of the hour grid, the busiest hour and
// day, the order of every list and every figure as a string. letterview.js draws the answer and
// test/letter.test.js runs that file over it; what is asserted here is the answer itself.

// A V2 letter opening at `from`, in the shape recap.js writes. `active` is [hour index, tokens,
// cents]; everything else is a small real week, which `over` replaces field by field
function v2At(from, active, over) {
  const t = new Array(168).fill(0), c = new Array(168).fill(0);
  for (const [i, tok, cents] of active) { t[i] = tok; c[i] = cents; }
  const sum = active.reduce((a, e) => a + e[1], 0);
  const cost = active.reduce((a, e) => a + e[2], 0) / 100;
  return Object.assign({
    v: 2, id: from + 7 * DAY, from, to: from + 7 * DAY, takenAt: from + 7 * DAY, read: false,
    end: { p: 50, at: from + 7 * DAY - HOUR },
    tokens: { input: 0, output: 0, cache_creation: 0, cache_read: sum }, req: 10, cost,
    hours: { t, c }, projects: [], models: [], agents: [],
    kc: { input: 0, output: 0, cache_creation: 0, cache_read: cost },
    cover: { pts: 5, firstAt: from + HOUR, since: from }, tier: TIER
  }, over);
}
function clock(ms) { const d = new Date(ms); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
// a local 22:00, so the window touches eight calendar days whatever zone the suite runs in, taken
// up to the next whole hour of the epoch because that is where a letter's hours start (weekly.js,
// hourBase). In a zone half an hour off UTC that is 22:30, and every clock below reads :30
const L0 = Math.ceil(new Date(2027, 0, 11, 22, 0, 0).getTime() / HOUR) * HOUR;
const cellsOf = (w) => w.rows.reduce((a, r) => a.concat(r.cells.filter(Boolean)), []);

test('the hours are laid on calendar days, and the levels are quartiles of the hours that ran', () => {
  const ten = Array.from({ length: 10 }, (_, k) => [10 + k * 12, (k + 1) * 100, k + 1]);
  const w = P.compose(v2At(L0, ten), null).units.tok.when;
  assert.equal(w.kind, 'heat');
  assert.equal(w.rows.length, 8, 'a window that opens at 22:00 touches eight calendar days');
  assert.equal(w.rows[0].cells.filter(Boolean).length, 2, 'the first day holds its last two hours');
  assert.equal(w.rows[7].cells.filter(Boolean).length, 22, 'and the last its first twenty-two');
  assert.equal(cellsOf(w).length, 168, 'every hour of the window is a cell, and no other');
  // FOUR QUARTILES OF THE HOURS THAT RAN, nought for the rest. 100..1000: the cuts fall at 300, 500
  // and 700, so the levels come out three, two, two and three
  const count = (lv) => cellsOf(w).filter((c) => c.l === lv).length;
  assert.deepEqual([count(1), count(2), count(3), count(4)], [3, 2, 2, 3]);
  assert.equal(count(0), 158, 'every hour that did not run is level nought');
  assert.equal(w.legend, true, 'ten hours: the legend explains real levels');
  assert.deepEqual(w.foot, ['10 active hours', 'Peak ' + w.rows.find((r) => r.cells.some((c) => c && c.pk)).label + ' ' + clock(L0 + (10 + 9 * 12) * HOUR)]);
  // the "All week" row: one bar per hour of the day, the busiest at full height
  assert.equal(w.hod.bars.length, 24);
  assert.equal(w.hod.bars[w.hod.top].h, 100);
  assert.equal(w.hod.label, clock(L0 + (10 + 9 * 12) * HOUR), 'its clock is written beside it');
  // ...UNDER EIGHT, quartiles are not a distribution: every lit hour is full and no legend is drawn
  const few = P.compose(v2At(L0, ten.slice(0, 7)), null).units.tok.when;
  assert.deepEqual(cellsOf(few).filter((c) => c.l > 0).map((c) => c.l), [4, 4, 4, 4, 4, 4, 4]);
  assert.equal(few.legend, false);
  assert.equal(Pi.FEW_HOURS, 8);
});

test('the peak is the first busiest hour, and the busiest day is the one drawn in ink', () => {
  const w = P.compose(v2At(L0, [[5, 900, 1], [30, 900, 1], [31, 50, 1]]), null).units.tok.when;
  const pk = cellsOf(w).filter((c) => c.pk);
  assert.equal(pk.length, 1, 'one peak, even on a tie');
  assert.ok(/ · 900 tokens$/.test(pk[0].t));
  const peakRow = w.rows.findIndex((r) => r.cells.some((c) => c && c.pk));
  assert.equal(peakRow, w.rows.findIndex((r) => r.cells.some((c) => c && c.t.indexOf(clock(L0 + 5 * HOUR)) > 0)),
    'and it is the earlier of the two');
  assert.equal(w.rows.filter((r) => r.top).length, 1, 'one busiest day');
  assert.equal(w.rows.find((r) => r.top).total, '950', 'the day with 900 + 50');
  // the grid's own description, for a reader who cannot see it, is the host's sentence too
  assert.ok(/^Tokens by hour\. 3 active hours\. Busiest day .+, 950 tokens\. Peak hour .+, 900 tokens\.$/.test(w.aria), w.aria);
});

test('the lists are sorted by the value shown, six and then Other', () => {
  // THE REPORTED FAULT: lists were ranked by cost and drawn as tokens, so they read as unsorted.
  // Eight projects whose token order and cost order differ, as weekly.js's union keeps them
  const projects = [
    { n: 'a', t: 800, c: 1 }, { n: 'b', t: 700, c: 8 }, { n: 'c', t: 600, c: 2 }, { n: 'd', t: 500, c: 7 },
    { n: 'e', t: 400, c: 3 }, { n: 'f', t: 300, c: 6 }, { n: 'g', t: 200, c: 4 }, { n: 'h', t: 100, c: 5 }
  ];
  const l = v2At(L0, [[3, 3600, 3600]], { projects, cost: 36, tokens: { input: 0, output: 0, cache_creation: 0, cache_read: 3600 } });
  const v = P.compose(l, null);
  const tok = v.units.tok.lists[0][0], usd = v.units.usd.lists[0][0];
  assert.equal(tok.label, 'By project');
  assert.deepEqual(tok.rows.map((r) => r.n), ['a', 'b', 'c', 'd', 'e', 'f', 'Other'], 'by tokens');
  assert.deepEqual(usd.rows.map((r) => r.n), ['b', 'd', 'f', 'h', 'g', 'e', 'Other'], 'by dollars');
  assert.equal(tok.rows[6].v, '300', 'Other is what the six did not hold: 3,600 less 3,300');
  assert.equal(usd.rows[6].v, '$3', 'and in dollars, 36 less 33');
  assert.equal(tok.rows[0].w, 100, 'the bar is scaled to the longest row of the list');
  assert.equal(tok.rows[5].w, 38);
  assert.equal(tok.rows[0].s, '22%', 'and the share is of the whole week');
  // ...and every row says what it is in words, for the hover
  assert.equal(tok.rows[0].t, 'a: 800 tokens, 22%');
});

test('a local model has no price: it says local and stands last in dollars, and its tokens still count', () => {
  const models = [{ n: 'Opus 5.5', t: 1000, c: 9 }, { n: 'qwen3.8:27b', t: 5000, c: 0, l: 1 }];
  const l = v2At(L0, [[3, 6000, 900]], { models, cost: 9 });
  const v = P.compose(l, null);
  const tok = v.units.tok.lists[0][1].rows, usd = v.units.usd.lists[0][1].rows;
  assert.deepEqual(tok.map((r) => r.n), ['qwen3.8:27b', 'Opus 5.5'], 'in tokens it is the biggest');
  assert.deepEqual(usd.map((r) => [r.n, r.v, r.w, r.local]), [['Opus 5.5', '$9', 100, false], ['qwen3.8:27b', 'local', null, true]],
    'in dollars it has no figure and no bar, and stands last');
  assert.equal(usd[1].t, 'qwen3.8:27b: no API price (local model)');
  // a whole week of local models has nothing to rank in dollars, so there is no dollar side at all
  const free = P.compose(v2At(L0, [[3, 6000, 0]], { models: [models[1]], cost: 0 }), null);
  assert.equal(free.units.usd, undefined);
});

test('agents carry how many times each ran', () => {
  const agents = [{ k: 'main', t: 900, c: 9, r: 11 }, { k: 'designer', t: 300, c: 3, r: 1 }, { k: 'code-reviewer', t: 200, c: 2, r: 9 }];
  const l = v2At(L0, [[3, 1400, 1400]], { agents, cost: 14 });
  const rows = P.compose(l, null).units.tok.lists[1][0].rows;
  assert.deepEqual(rows.map((r) => [r.n, r.s]), [['Main sessions', '11 sessions'], ['designer', '1 run'], ['code-reviewer', '9 runs']]);
  // a V1 letter kept only the main sessions' share of each day, so it has two rows and no counts
  fresh({ letters: [Object.assign(row(W1, 75, false), { days: [{ d: '2027-01-10', t: 10, m: 6 }], tokens: { input: 10 } })] });
  const v1 = recap.page().view.units.tok.lists[1][0].rows;
  assert.deepEqual(v1.map((r) => [r.n, r.v]), [['Main sessions', '6'], ['Subagents', '4']]);
});

test('a V1 cost that priced a local model as Opus is drawn as written and never compared', () => {
  // UNTIL 1.54.0 A MODEL WITH NO API PRICE WAS PRICED AS OPUS (weekly.js, CLAUDE_RE), and a V1
  // letter that ran one has that figure for good: a stored letter is never rewritten. So its cost
  // is drawn as it was written, and a "vs" between it and a V2 cost is a comparison of two prices
  const cur = v2At(W2, [[3, 1000, 1000]], { cost: 10 });
  const clean = Object.assign(row(W1, 75, true), { cost: 20, models: [{ n: 'Opus 5.5', t: 1, c: 20 }] });
  const local = Object.assign(row(W1, 75, true), { cost: 20, models: [{ n: 'qwen3.8:27b', t: 1, c: 20 }] });
  assert.equal(P.compose(cur, clean).sum[3].d, '−50% vs last week', 'a Claude-only week compares');
  assert.equal(P.compose(cur, local).sum[3].d, '', 'a week that ran a local model does not');
  assert.notEqual(P.compose(cur, local).sum[1].d, '', 'tokens are tokens either way, so that comparison stands');
  assert.equal(Pi.costComparable(local), false);
  assert.equal(Pi.costComparable(cur), true, 'a V2 letter was priced by this version');
  // ...and the figure's own tooltip says which rule priced it, so it is true of each letter
  const tip = (l) => P.compose(l, null).sum[3].title;
  assert.equal(tip(cur), '$10.00 at API prices. Local models have no API price and count as nothing');
  assert.equal(tip(local), '$20.00 at API prices. Written before 1.54.0, which priced models with no API price as Opus');
  assert.equal(tip(clean), '$20.00 at API prices', 'a Claude-only V1 week makes no claim about local models');
});

test('last week is the week straight before, or nothing', () => {
  // a week nobody wrote a letter for (the machine was off across a reset) does not turn the week
  // before it into "last week"
  fresh({ letters: [row(W1, 75, true), row(W3, 64, false)] });
  const sum = recap.page().view.sum;
  assert.equal(sum[0].d, '', 'no "last week" line');
  assert.equal(sum[0].meter.tick, null, 'and no tick');
  assert.ok(sum.every((c) => !c.d), 'and no comparison under any figure');
  fresh({ letters: [row(W2, 75, true), row(W3, 64, false)] });
  assert.equal(recap.page().view.sum[0].d, 'last week 75%', 'the adjacent week is last week');
});

test('a hand-edited hours block cannot make a grid out of nothing', () => {
  const l = v2At(L0, [[3, 1000, 10]]);
  l.hours.t[4] = 'lots'; l.hours.t[5] = -9; l.hours.t[6] = null; l.hours.t[7] = true; l.hours.c[3] = NaN;
  const w = P.compose(l, null).units.tok.when;
  assert.deepEqual(cellsOf(w).filter((c) => c.l > 0).length, 1, 'one hour ran, whatever else the slots hold');
  const usd = P.compose(l, null).units.usd;
  assert.ok(usd, 'the letter\'s cost is still a cost');
  assert.equal(cellsOf(usd.when).filter((c) => c.l > 0).length, 0, 'but no hour has a readable one');
  // hours that are not a block at all, or a window no week could be: no grid, and no throw
  assert.equal(P.compose(v2At(L0, [[3, 1000, 10]], { hours: 'x' }), null).units.tok.when, null);
  const wide = v2At(L0, [[3, 1000, 10]]);
  wide.from = 0;
  assert.equal(P.compose(wide, null).units.tok.when, null, 'a span of decades is not laid out hour by hour');
  assert.equal(Pi.MAX_SPAN, 8 * DAY);
});

// THE CLOCKS CHANGE INSIDE SOME WEEKS, and the grid is laid on local calendar days. The suite runs
// in whatever zone the machine is in, which may have no daylight saving at all, so this one test
// moves itself into a zone that does (Node reads process.env.TZ again on assignment) and puts the
// machine's zone back whatever happens
test('a week the clocks change in keeps every token: the repeated hour is one cell, the skipped one none', () => {
  const was = process.env.TZ;
  try {
    process.env.TZ = 'America/New_York';
    const week = (y, m, d) => {
      const from = Math.ceil(new Date(y, m, d, 22, 0, 0).getTime() / HOUR) * HOUR;
      return v2At(from, Array.from({ length: 168 }, (_, i) => [i, 1000 + i, 1]));
    };
    const all = Array.from({ length: 168 }, (_, i) => 1000 + i).reduce((a, b) => a + b, 0);
    // 2026-11-01, 02:00 back to 01:00: two hours of the week share one local hour
    const back = Pi.hourGrid(week(2026, 9, 28));
    assert.equal(back.cells.length, 167, 'the repeated 01:00 is one cell');
    assert.equal(back.cells.reduce((a, c) => a + c.t, 0), all, 'holding both hours');
    // 2027-03-14, 02:00 forward to 03:00: that day has twenty-three hours, and nothing is lost
    const fwd = Pi.hourGrid(week(2027, 2, 10));
    const rows = P.compose(week(2027, 2, 10), null).units.tok.when.rows;
    assert.equal(rows.find((r) => r.label === 'Sun').cells.filter(Boolean).length, 23);
    assert.equal(fwd.cells.reduce((a, c) => a + c.t, 0), all);
  } finally {
    if (was === undefined) delete process.env.TZ; else process.env.TZ = was;
  }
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
